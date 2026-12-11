use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    process::{Command, Output},
    time::Duration,
};

use anyhow::{bail, Context, Result};
use chrono::Utc;
use clap::Parser;
use hmac::{Hmac, Mac};
use reqwest::{
    blocking::Client,
    header::{HeaderMap, HeaderValue, AUTHORIZATION, HOST},
    redirect::Policy,
};
use sha2::{Digest, Sha256};
use uuid::Uuid;

const API_HOST: &str = "cdn.aliyuncs.com";
const API_VERSION: &str = "2018-05-10";
const CREDENTIALS_FILE: &str = "/etc/aliyun/cdn-certbot.env";

#[derive(Debug, Parser)]
#[command(
    name = "certbot-cdn-sync",
    about = "Manage an Alibaba Cloud CDN certificate and cache",
    long_about = "Use as a Certbot deploy hook to upload a renewed certificate, or pass --refresh-cache to force-refresh the configured domain's CDN cache. Certificate uploads read RENEWED_LINEAGE and RENEWED_DOMAINS, then validate fullchain.pem and privkey.pem.\n\nThe Alibaba CDN API requires SSLPri as an RPC query parameter. The request is sent over HTTPS; the private key is never written to local logs or command arguments."
)]
struct Args {
    /// CDN accelerated domain covered by the certificate.
    #[arg(long, default_value = "subtlemedical.cn")]
    domain: String,

    /// Root-owned, owner-only file containing ALIYUN_ACCESS_KEY_ID and ALIYUN_ACCESS_KEY_SECRET.
    #[arg(long, default_value = CREDENTIALS_FILE)]
    credentials_file: PathBuf,

    /// Certbot lineage directory. Defaults to the RENEWED_LINEAGE hook variable.
    #[arg(long)]
    lineage: Option<PathBuf>,

    /// Validate the certificate and key without calling Alibaba Cloud.
    #[arg(long)]
    dry_run: bool,

    /// Refresh the CDN cache for the configured domain instead of uploading a certificate.
    #[arg(long)]
    refresh_cache: bool,
}

struct Credentials {
    access_key_id: String,
    access_key_secret: String,
    security_token: Option<String>,
}

fn main() {
    if let Err(error) = run() {
        eprintln!("certbot-cdn-sync: {error:#}");
        std::process::exit(1);
    }
}

fn run() -> Result<()> {
    let args = Args::parse();
    validate_domain(&args.domain)?;

    if args.refresh_cache {
        if args.dry_run {
            println!("Would force-refresh the CDN cache for {}.", args.domain);
            return Ok(());
        }

        let credentials = read_credentials(&args.credentials_file)?;
        let request_id = refresh_cdn_cache(&args.domain, &credentials)?;
        println!(
            "Submitted a forced CDN cache refresh for {} (request {}).",
            args.domain, request_id
        );
        return Ok(());
    }

    if let Ok(renewed_domains) = std::env::var("RENEWED_DOMAINS") {
        if !renewed_domains
            .split_whitespace()
            .any(|renewed| names_match(renewed, &args.domain))
        {
            println!(
                "Skipping: the renewed certificate does not cover {}.",
                args.domain
            );
            return Ok(());
        }
    }

    let lineage = match args.lineage {
        Some(path) => path,
        None => std::env::var_os("RENEWED_LINEAGE")
            .map(PathBuf::from)
            .context("RENEWED_LINEAGE is missing; pass --lineage for a manual invocation")?,
    };
    let certificate_path = lineage.join("fullchain.pem");
    let private_key_path = lineage.join("privkey.pem");

    check_private_file(&private_key_path)?;
    validate_certificate_and_key(&certificate_path, &private_key_path, &args.domain)?;

    let certificate = fs::read_to_string(&certificate_path)
        .with_context(|| format!("could not read {}", certificate_path.display()))?;
    let private_key = fs::read_to_string(&private_key_path)
        .with_context(|| format!("could not read {}", private_key_path.display()))?;
    let fingerprint = hex::encode(Sha256::digest(certificate.as_bytes()));
    let cert_name = format!(
        "certbot-{}-{}",
        args.domain.replace('.', "-"),
        &fingerprint[..16]
    );

    if args.dry_run {
        println!(
            "Certificate and private key are valid for {} (SHA-256 {}); upload skipped.",
            args.domain, fingerprint
        );
        return Ok(());
    }

    let credentials = read_credentials(&args.credentials_file)?;
    let request_id = upload_certificate(
        &args.domain,
        &cert_name,
        &certificate,
        &private_key,
        &credentials,
    )?;
    println!(
        "Updated the Alibaba CDN certificate for {} (SHA-256 {}, request {}).",
        args.domain, fingerprint, request_id
    );
    Ok(())
}

fn validate_domain(domain: &str) -> Result<()> {
    if domain.is_empty()
        || domain.len() > 253
        || domain.starts_with('.')
        || domain.ends_with('.')
        || domain
            .bytes()
            .any(|b| !(b.is_ascii_alphanumeric() || b == b'-' || b == b'.'))
    {
        bail!("invalid domain name: {domain}");
    }
    Ok(())
}

fn names_match(renewed_name: &str, configured_domain: &str) -> bool {
    if renewed_name.eq_ignore_ascii_case(configured_domain) {
        return true;
    }
    match renewed_name.strip_prefix("*.") {
        Some(suffix) => configured_domain
            .to_ascii_lowercase()
            .ends_with(&format!(".{suffix}")),
        None => false,
    }
}

fn check_private_file(path: &Path) -> Result<()> {
    let metadata = fs::metadata(path)
        .with_context(|| format!("could not inspect private key {}", path.display()))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::{MetadataExt, PermissionsExt};
        if metadata.uid() != 0 || metadata.permissions().mode() & 0o077 != 0 {
            bail!(
                "private key {} must be root-owned and inaccessible to group or other users (expected mode 0600)",
                path.display()
            );
        }
    }
    Ok(())
}

fn validate_certificate_and_key(cert: &Path, key: &Path, domain: &str) -> Result<()> {
    run_openssl(&[
        "x509",
        "-in",
        path_arg(cert)?,
        "-noout",
        "-checkhost",
        domain,
    ])
    .context("certificate does not match the configured CDN domain")?;
    run_openssl(&["x509", "-in", path_arg(cert)?, "-noout", "-checkend", "0"])
        .context("certificate has expired or is not currently valid")?;
    run_openssl(&["pkey", "-in", path_arg(key)?, "-noout", "-check"])
        .context("private key is invalid or cannot be read")?;

    let cert_public_key = run_openssl(&["x509", "-in", path_arg(cert)?, "-pubkey", "-noout"])
        .context("could not read the certificate public key")?;
    let private_public_key = run_openssl(&["pkey", "-in", path_arg(key)?, "-pubout"])
        .context("could not derive the private key public component")?;
    if cert_public_key.stdout != private_public_key.stdout {
        bail!("certificate and private key do not match");
    }
    Ok(())
}

fn path_arg(path: &Path) -> Result<&str> {
    path.to_str().context("certificate path is not valid UTF-8")
}

fn run_openssl(args: &[&str]) -> Result<Output> {
    let output = Command::new("openssl")
        .args(args)
        .output()
        .context("OpenSSL is required to validate the Certbot files")?;
    if !output.status.success() {
        bail!("OpenSSL validation command failed");
    }
    Ok(output)
}

fn read_credentials(path: &Path) -> Result<Credentials> {
    let metadata = fs::metadata(path)
        .with_context(|| format!("could not inspect credentials file {}", path.display()))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::{MetadataExt, PermissionsExt};
        if metadata.uid() != 0 || metadata.permissions().mode() & 0o077 != 0 {
            bail!(
                "credentials file {} must be root-owned and accessible only to root (chmod 600)",
                path.display()
            );
        }
    }

    let content = fs::read_to_string(path)
        .with_context(|| format!("could not read credentials file {}", path.display()))?;
    let mut values = BTreeMap::new();
    for (line_number, line) in content.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let (name, value) = line.split_once('=').with_context(|| {
            format!("invalid credentials-file entry on line {}", line_number + 1)
        })?;
        let name = name.trim();
        let value = value.trim();
        if !matches!(
            name,
            "ALIYUN_ACCESS_KEY_ID" | "ALIYUN_ACCESS_KEY_SECRET" | "ALIYUN_SECURITY_TOKEN"
        ) {
            bail!(
                "unsupported credentials-file entry on line {}",
                line_number + 1
            );
        }
        if value.is_empty() || values.insert(name.to_owned(), value.to_owned()).is_some() {
            bail!(
                "empty or duplicate credentials-file entry on line {}",
                line_number + 1
            );
        }
    }

    let access_key_id = values
        .remove("ALIYUN_ACCESS_KEY_ID")
        .context("ALIYUN_ACCESS_KEY_ID is missing from credentials file")?;
    let access_key_secret = values
        .remove("ALIYUN_ACCESS_KEY_SECRET")
        .context("ALIYUN_ACCESS_KEY_SECRET is missing from credentials file")?;
    let security_token = values.remove("ALIYUN_SECURITY_TOKEN");
    Ok(Credentials {
        access_key_id,
        access_key_secret,
        security_token,
    })
}

fn upload_certificate(
    domain: &str,
    cert_name: &str,
    certificate: &str,
    private_key: &str,
    credentials: &Credentials,
) -> Result<String> {
    let params = BTreeMap::from([
        ("CertName", cert_name),
        ("CertType", "upload"),
        ("DomainName", domain),
        ("SSLPri", private_key),
        ("SSLProtocol", "on"),
        ("SSLPub", certificate),
    ]);
    call_cdn_api(
        "SetCdnDomainSSLCertificate",
        &params,
        credentials,
        "certificate update",
    )
}

fn refresh_cdn_cache(domain: &str, credentials: &Credentials) -> Result<String> {
    let object_path = format!("https://{domain}/");
    let params = BTreeMap::from([
        ("Force", "true"),
        ("ObjectPath", object_path.as_str()),
        ("ObjectType", "Directory"),
    ]);
    call_cdn_api("RefreshObjectCaches", &params, credentials, "cache refresh")
}

fn call_cdn_api(
    action: &str,
    params: &BTreeMap<&str, &str>,
    credentials: &Credentials,
    operation: &str,
) -> Result<String> {
    let canonical_query = params
        .iter()
        .map(|(name, value)| format!("{}={}", rfc3986(name), rfc3986(value)))
        .collect::<Vec<_>>()
        .join("&");

    let body_hash = hex::encode(Sha256::digest(b""));
    let date = Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string();
    let nonce = Uuid::new_v4().to_string();
    let mut signed_headers = BTreeMap::from([
        ("host", API_HOST.to_owned()),
        ("x-acs-action", action.to_owned()),
        ("x-acs-content-sha256", body_hash.clone()),
        ("x-acs-date", date.clone()),
        ("x-acs-signature-nonce", nonce.clone()),
        ("x-acs-version", API_VERSION.to_owned()),
    ]);
    if credentials.security_token.is_some() {
        signed_headers.insert(
            "x-acs-security-token",
            credentials.security_token.clone().unwrap_or_default(),
        );
    }
    let signed_header_names = signed_headers.keys().copied().collect::<Vec<_>>().join(";");
    let canonical_headers = signed_headers
        .iter()
        .map(|(name, value)| format!("{name}:{value}\n"))
        .collect::<String>();
    let canonical_request = format!(
        "POST\n/\n{canonical_query}\n{canonical_headers}\n{signed_header_names}\n{body_hash}"
    );
    let canonical_hash = hex::encode(Sha256::digest(canonical_request.as_bytes()));
    let string_to_sign = format!("ACS3-HMAC-SHA256\n{canonical_hash}");
    let mut mac = Hmac::<Sha256>::new_from_slice(credentials.access_key_secret.as_bytes())
        .expect("HMAC accepts keys of any length");
    mac.update(string_to_sign.as_bytes());
    let signature = hex::encode(mac.finalize().into_bytes());
    let authorization = format!(
        "ACS3-HMAC-SHA256 Credential={},SignedHeaders={},Signature={signature}",
        credentials.access_key_id, signed_header_names
    );

    let mut headers = HeaderMap::new();
    headers.insert(HOST, HeaderValue::from_static(API_HOST));
    headers.insert("x-acs-action", HeaderValue::from_str(action)?);
    headers.insert("x-acs-content-sha256", HeaderValue::from_str(&body_hash)?);
    headers.insert("x-acs-date", HeaderValue::from_str(&date)?);
    headers.insert("x-acs-signature-nonce", HeaderValue::from_str(&nonce)?);
    headers.insert("x-acs-version", HeaderValue::from_static(API_VERSION));
    headers.insert(AUTHORIZATION, HeaderValue::from_str(&authorization)?);
    if let Some(token) = &credentials.security_token {
        headers.insert("x-acs-security-token", HeaderValue::from_str(token)?);
    }

    // The CDN API defines SSLPri as an RPC query parameter. Keep the request on
    // the fixed HTTPS endpoint, disable redirects and proxies, and never print
    // the URL because it contains the private key.
    let url = format!("https://{API_HOST}/?{canonical_query}");
    let client = Client::builder()
        .timeout(Duration::from_secs(60))
        .redirect(Policy::none())
        .no_proxy()
        .build()
        .context("could not create HTTPS client")?;
    let response = client.post(url).headers(headers).send().map_err(|_| {
        anyhow::anyhow!("Alibaba CDN API request failed; request details suppressed")
    })?;

    let status = response.status();
    let body = response
        .bytes()
        .map_err(|_| anyhow::anyhow!("could not read Alibaba CDN API response"))?;
    let parsed: serde_json::Value = serde_json::from_slice(&body)
        .map_err(|_| anyhow::anyhow!("Alibaba CDN API returned an unreadable response"))?;
    if !status.is_success() || parsed.get("Code").is_some() {
        let code = parsed
            .get("Code")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("unknown");
        let request_id = parsed
            .get("RequestId")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("unavailable");
        bail!("Alibaba CDN API rejected the {operation} (HTTP {status}, code {code}, request {request_id})");
    }
    parsed
        .get("RequestId")
        .and_then(serde_json::Value::as_str)
        .map(str::to_owned)
        .context("Alibaba CDN API response did not include a request ID")
}

fn rfc3986(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            encoded.push(byte as char);
        } else {
            use std::fmt::Write;
            write!(&mut encoded, "%{byte:02X}").expect("writing to String cannot fail");
        }
    }
    encoded
}
