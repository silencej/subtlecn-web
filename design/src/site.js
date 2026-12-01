import "@phosphor-icons/web/regular";
import "@fontsource-variable/noto-sans-sc/wght.css";
import "./styles.css";

const primaryLinks = [
  ["index.html", "首页", "home"],
  ["about.html", "关于我们", "about"],
  ["products.html", "产品介绍", "products"],
  ["research.html", "科研与技术", "research"],
  ["news.html", "新闻中心", "news"],
];

const page = document.body.dataset.page || "home";
const activePage = page.startsWith("product") ? "products" : page.startsWith("research") ? "research" : page.startsWith("news") ? "news" : page;

const header = document.querySelector("[data-site-header]");
if (header) {
  header.innerHTML = `
    <header class="site-header">
      <div class="container header-inner">
        <a class="brand" href="index.html" aria-label="深知透医首页">
          <img src="/assets/brand-wordmark.png" alt="深知透医" width="255" height="70">
        </a>
        <button class="menu-toggle" type="button" aria-label="打开导航" aria-expanded="false" aria-controls="primary-navigation">
          <i class="ph ph-list" aria-hidden="true"></i>
        </button>
        <nav class="primary-nav" id="primary-navigation" aria-label="主导航">
          ${primaryLinks.map(([href, label, key]) => `<a href="${href}" ${activePage === key ? 'aria-current="page"' : ""}>${label}</a>`).join("")}
          <a class="nav-contact" href="contact.html">联系我们 <i class="ph ph-arrow-up-right" aria-hidden="true"></i></a>
        </nav>
      </div>
    </header>`;
}

const footer = document.querySelector("[data-site-footer]");
if (footer) {
  footer.innerHTML = `
    <footer class="site-footer">
      <div class="container footer-main">
        <div class="footer-brand">
          <a class="brand" href="index.html" aria-label="深知透医首页"><img src="/assets/brand-wordmark.png" alt="深知透医" width="255" height="70"></a>
          <p class="footer-english">The Leader in AI-Powered Image Acquisition.</p>
          <p>让更多患者获得更安全、更可及的影像检查。</p>
          <span class="eyebrow">A LEADER IN INNOVATION</span>
        </div>
        <div class="footer-column">
          <h2>产品技术</h2>
          <a href="product-detail.html?product=sumr">SuMR™ · MRI 加速</a>
          <a href="product-detail.html?product=supet">SuPET™ · PET 图像优化</a>
          <a href="products.html#applications">行业应用</a>
          <a href="research.html">科研证据</a>
        </div>
        <div class="footer-column">
          <h2>关于我们</h2>
          <a href="about.html#team">团队与能力</a>
          <a href="news.html?type=company">公司新闻</a>
          <a href="news.html?type=industry">产业新闻</a>
          <a href="contact.html">联系我们</a>
        </div>
        <div class="footer-column footer-contact">
          <h2>联系渠道</h2>
          <a href="mailto:sammy@subtlemedical.cn">商务：sammy@subtlemedical.cn</a>
          <a href="mailto:zhaowen@subtlemedical.cn">招聘：zhaowen@subtlemedical.cn</a>
          <span>办公地点：上海 · 长沙</span>
        </div>
      </div>
      <div class="container footer-legal">
        <span>© 2025 Subtle Medical. All rights reserved.</span>
        <div class="legal-links" aria-label="备案信息">
          <span>沪ICP备2021015818号-1</span>
          <span>网安备案编号待核验</span>
          <span>医疗器械互联网信息服务备案：适用性及编号待核验</span>
        </div>
      </div>
    </footer>`;
}

const menuButton = document.querySelector(".menu-toggle");
const navigation = document.querySelector(".primary-nav");
menuButton?.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!isOpen));
  menuButton.setAttribute("aria-label", isOpen ? "打开导航" : "关闭导航");
  menuButton.innerHTML = `<i class="ph ${isOpen ? "ph-list" : "ph-x"}" aria-hidden="true"></i>`;
  navigation?.classList.toggle("is-open", !isOpen);
  document.body.classList.toggle("menu-open", !isOpen);
});

navigation?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    menuButton?.setAttribute("aria-expanded", "false");
    navigation.classList.remove("is-open");
    document.body.classList.remove("menu-open");
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menuButton?.getAttribute("aria-expanded") === "true") menuButton.click();
});

document.querySelectorAll("[data-filter-group]").forEach((group) => {
  const buttons = [...group.querySelectorAll("[data-filter]")];
  const cards = [...document.querySelectorAll(`[data-filterable="${group.dataset.filterGroup}"]`)];
  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      buttons.forEach((item) => {
        const selected = item === button;
        item.classList.toggle("is-selected", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      const value = button.dataset.filter;
      cards.forEach((card) => {
        card.hidden = value !== "all" && card.dataset.category !== value;
      });
    });
  });
});

const productDetails = {
  sumr: {
    label: "MRI · SuMR™",
    title: "让 MRI 采集流程更高效",
    description: "SuMR™ 面向 MRI 图像采集流程，提供深度学习图像增强能力，帮助在临床流程中保留所需影像信息。具体适用范围以产品资料与批准信息为准。",
    features: ["MRI 图像增强", "采集流程优化", "临床工作流适配"],
  },
  supet: {
    label: "PET · SuPET™",
    title: "提升 PET 图像的可用性",
    description: "SuPET™ 面向 PET 图像处理场景，辅助提升图像质量。具体性能、适用范围与使用条件以经核验的产品资料为准。",
    features: ["PET 图像优化", "低剂量场景支持", "临床工作流适配"],
  },
};

if (page === "product-detail") {
  const product = productDetails[new URLSearchParams(location.search).get("product")] || productDetails.sumr;
  document.querySelector("[data-product-label]")?.replaceChildren(product.label);
  document.querySelector("[data-product-title]")?.replaceChildren(product.title);
  document.querySelector("[data-product-description]")?.replaceChildren(product.description);
  const featureList = document.querySelector("[data-product-features]");
  if (featureList) featureList.innerHTML = product.features.map((feature) => `<li><i class="ph ph-check" aria-hidden="true"></i>${feature}</li>`).join("");
}

const supportForm = document.querySelector("[data-support-form]");
supportForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const status = supportForm.querySelector("[data-form-status]");
  if (status) status.textContent = "演示表单已填写，当前尚未连接真实发送服务。";
  supportForm.reset();
});

const storyTitle = new URLSearchParams(location.search).get("title");
if (storyTitle) {
  const title = document.querySelector("[data-story-title]");
  if (title) title.textContent = storyTitle;
}
