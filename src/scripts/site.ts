interface ProductInfo {
  label: string;
  title: string;
  description: string;
  features: string[];
}

const page = document.body.dataset.page ?? "home";

const menuButton = document.querySelector<HTMLButtonElement>(".menu-toggle");
const navigation = document.querySelector<HTMLElement>(".primary-nav");

menuButton?.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!isOpen));
  menuButton.setAttribute("aria-label", isOpen ? "打开导航" : "关闭导航");
  menuButton.innerHTML = `<i class="ph ${isOpen ? "ph-list" : "ph-x"}" aria-hidden="true"></i>`;
  navigation?.classList.toggle("is-open", !isOpen);
  document.body.classList.toggle("menu-open", !isOpen);
});

navigation?.querySelectorAll<HTMLAnchorElement>("a").forEach((link) => {
  link.addEventListener("click", () => {
    menuButton?.setAttribute("aria-expanded", "false");
    navigation.classList.remove("is-open");
    document.body.classList.remove("menu-open");
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menuButton?.getAttribute("aria-expanded") === "true") menuButton.click();
});

document.querySelectorAll<HTMLElement>("[data-filter-group]").forEach((group) => {
  const buttons = [...group.querySelectorAll<HTMLButtonElement>("[data-filter]")];
  const filterable = group.dataset.filterGroup;
  const cards = [...document.querySelectorAll<HTMLElement>(`[data-filterable="${filterable}"]`)];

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

const productDetails: Record<string, ProductInfo> = {
  sumr: {
    label: "MRI · SupMR™",
    title: "让 MRI 采集流程更高效",
    description: "SupMR™ 面向 MRI 图像采集流程，提供深度学习图像增强能力，帮助在临床流程中保留所需影像信息。具体适用范围以产品资料与批准信息为准。",
    features: ["MRI 图像增强", "采集流程优化", "临床工作流适配"],
  },
  supet: {
    label: "PET · SupPET™",
    title: "提升 PET 图像的可用性",
    description: "SupPET™ 面向 PET 图像处理场景，辅助提升图像质量。具体性能、适用范围与使用条件以经核验的产品资料为准。",
    features: ["PET 图像优化", "低剂量场景支持", "临床工作流适配"],
  },
};

if (page === "product-detail") {
  const productKey = new URLSearchParams(window.location.search).get("product") ?? "sumr";
  const product = productDetails[productKey] ?? productDetails.sumr;
  document.querySelector("[data-product-label]")?.replaceChildren(product.label);
  document.querySelector("[data-product-title]")?.replaceChildren(product.title);
  document.querySelector("[data-product-description]")?.replaceChildren(product.description);
  const featureList = document.querySelector<HTMLUListElement>("[data-product-features]");
  if (featureList) {
    featureList.innerHTML = product.features.map((feature) => `<li><i class="ph ph-check" aria-hidden="true"></i>${feature}</li>`).join("");
  }
}

const supportForm = document.querySelector<HTMLFormElement>("[data-support-form]");
supportForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const status = supportForm.querySelector<HTMLElement>("[data-form-status]");
  if (status) status.textContent = "演示表单已填写，当前尚未连接真实发送服务。";
  supportForm.reset();
});

const storyTitle = new URLSearchParams(window.location.search).get("title");
if (storyTitle) {
  const title = document.querySelector<HTMLElement>("[data-story-title]");
  if (title) title.textContent = storyTitle;
}
