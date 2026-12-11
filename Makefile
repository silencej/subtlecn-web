.PHONY: dev test build install install-ossutil install-certbot-hook deploy

OSS_BUCKET ?= subtlecn-web
OSSUTIL_VERSION ?= 2.4.1
CERTBOT_HOST ?= stali1

dev:
	npm run dev -- --host 0.0.0.0 --port 40001 --strictPort

test:
	npm test

build:
	npm run build

install:
	$(MAKE) install-ossutil
	$(MAKE) install-certbot-hook

install-ossutil:
	@set -eu; \
	command -v curl >/dev/null 2>&1 || { echo "curl is required to install ossutil." >&2; exit 2; }; \
	command -v unzip >/dev/null 2>&1 || { echo "unzip is required; install it with: sudo apt install unzip" >&2; exit 2; }; \
	case "$$(uname -m)" in \
	  x86_64) arch=amd64 ;; \
	  aarch64|arm64) arch=arm64 ;; \
	  *) echo "Unsupported CPU architecture: $$(uname -m)" >&2; exit 2 ;; \
	esac; \
	tmpdir=$$(mktemp -d); \
	trap 'rm -rf "$$tmpdir"' EXIT; \
	archive="ossutil-$(OSSUTIL_VERSION)-linux-$$arch.zip"; \
	curl --fail --location --show-error --silent "https://gosspublic.alicdn.com/ossutil/v2/$(OSSUTIL_VERSION)/$$archive" --output "$$tmpdir/$$archive"; \
	mkdir "$$tmpdir/unpacked"; \
	unzip -q "$$tmpdir/$$archive" -d "$$tmpdir/unpacked"; \
	test -f "$$tmpdir/unpacked/ossutil" || { echo "ossutil binary was not found in the downloaded archive." >&2; exit 2; }; \
	sudo install -m 0755 "$$tmpdir/unpacked/ossutil" /usr/local/bin/ossutil; \
	/usr/local/bin/ossutil -v

deploy: build
	@command -v ossutil >/dev/null 2>&1 || { echo "Install and configure ossutil before deploying." >&2; exit 2; }
	@command -v ssh >/dev/null 2>&1 || { echo "ssh is required to refresh the CDN cache on $(CERTBOT_HOST)." >&2; exit 2; }
	ssh -tt -o BatchMode=yes "$(CERTBOT_HOST)" 'sudo /usr/local/sbin/certbot-cdn-sync --refresh-cache --dry-run'
	ossutil sync ./dist/ "oss://$(OSS_BUCKET)/" --force
	ssh -tt -o BatchMode=yes "$(CERTBOT_HOST)" 'sudo /usr/local/sbin/certbot-cdn-sync --refresh-cache'


install-certbot-hook:
	@set -eu; \
	host="$(CERTBOT_HOST)"; \
	command -v ssh >/dev/null 2>&1 || { echo "ssh is required to install the Certbot hook." >&2; exit 2; }; \
	command -v rsync >/dev/null 2>&1 || { echo "rsync is required to install the Certbot hook." >&2; exit 2; }; \
	command -v cargo >/dev/null 2>&1 || { echo "Cargo is required to build the Certbot hook." >&2; exit 2; }; \
	command -v getconf >/dev/null 2>&1 || { echo "getconf is required to check libc compatibility." >&2; exit 2; }; \
	cargo build --release --locked --manifest-path tools/certbot-cdn-sync/Cargo.toml; \
	tmpdir=$$(mktemp -d); control_path="$$tmpdir/ssh-control"; \
	trap 'ssh -S "$$control_path" -O exit "$$host" >/dev/null 2>&1 || true; rm -rf "$$tmpdir"' EXIT; \
	ssh -M -N -f -o BatchMode=yes -o ControlPath="$$control_path" -o ControlPersist=90 "$$host"; \
	remote_ssh() { ssh -o BatchMode=yes -o ControlPath="$$control_path" -o ControlMaster=no "$$host" "$$@"; }; \
	local_os=$$(uname -s); local_arch=$$(uname -m); local_glibc=$$(getconf GNU_LIBC_VERSION); \
	remote_os=$$(remote_ssh uname -s); \
	remote_arch=$$(remote_ssh uname -m); \
	remote_glibc=$$(remote_ssh getconf GNU_LIBC_VERSION); \
	if [ "$$local_os" != "$$remote_os" ] || [ "$$local_arch" != "$$remote_arch" ] || [ "$$local_glibc" != "$$remote_glibc" ]; then \
	  echo "Build host ($$local_os/$$local_arch, $$local_glibc) does not match $$host ($$remote_os/$$remote_arch, $$remote_glibc)." >&2; exit 2; \
	fi; \
	remote_ssh 'command -v rsync >/dev/null && command -v openssl >/dev/null && command -v sudo >/dev/null' || { echo "rsync, OpenSSL, and sudo are required on $$host." >&2; exit 2; }; \
	remote_tmp=$$(remote_ssh mktemp -d /tmp/certbot-cdn-sync.XXXXXX); \
	rsync -a -e "ssh -o BatchMode=yes -o ControlPath=$$control_path -o ControlMaster=no" -- tools/certbot-cdn-sync/target/release/certbot-cdn-sync tools/certbot-cdn-sync/certbot-deploy-hook "$$host:$$remote_tmp/"; \
	ssh -tt -o ControlPath="$$control_path" -o ControlMaster=no "$$host" "set -e; sudo install -D -o root -g root -m 0755 '$$remote_tmp/certbot-cdn-sync' /usr/local/sbin/certbot-cdn-sync; sudo install -D -o root -g root -m 0755 '$$remote_tmp/certbot-deploy-hook' /etc/letsencrypt/renewal-hooks/deploy/50-cdn-certbot-sync; rm -rf -- '$$remote_tmp'"
