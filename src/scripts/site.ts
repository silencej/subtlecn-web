interface ProductInfo {
  label: string;
  title: string;
  description: string;
  features: string[];
}

const page = document.body.dataset.page ?? "home";
const isEnglish = document.documentElement.lang === "en";

const menuButton = document.querySelector<HTMLButtonElement>(".menu-toggle");
const navigation = document.querySelector<HTMLElement>(".primary-nav");

menuButton?.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!isOpen));
  menuButton.setAttribute("aria-label", isEnglish ? (isOpen ? "Open navigation" : "Close navigation") : (isOpen ? "打开导航" : "关闭导航"));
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

const demoFilters = [...document.querySelectorAll<HTMLSelectElement>("[data-demo-filter]")];
const demoCards = [...document.querySelectorAll<HTMLElement>("[data-demo-case]")];
const demoFilterStatus = document.querySelector<HTMLElement>("[data-demo-filter-status]");

const updateDemoCases = () => {
  const visibleCases = demoCards.filter((card) => {
    const matches = demoFilters.every((filter) => {
      const value = filter.value;
      const key = filter.dataset.demoFilter;
      return value === "all" || card.dataset[key ?? ""] === value;
    });
    card.hidden = !matches;
    return matches;
  });
  if (demoFilterStatus) demoFilterStatus.textContent = isEnglish ? `Showing ${visibleCases.length} example pairs` : `显示 ${visibleCases.length} 组示例`;
};

demoFilters.forEach((filter) => filter.addEventListener("change", updateDemoCases));
document.querySelector<HTMLButtonElement>("[data-demo-filter-reset]")?.addEventListener("click", () => {
  demoFilters.forEach((filter) => { filter.value = "all"; });
  updateDemoCases();
});

const demoLightbox = document.querySelector<HTMLDialogElement>("[data-demo-lightbox]");
const lightboxBefore = demoLightbox?.querySelector<HTMLImageElement>("[data-lightbox-before]");
const lightboxAfter = demoLightbox?.querySelector<HTMLImageElement>("[data-lightbox-after]");

document.querySelectorAll<HTMLButtonElement>("[data-demo-open]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!demoLightbox || !lightboxBefore || !lightboxAfter) return;
    const label = button.dataset.alt ?? "医学影像";
    lightboxBefore.src = button.dataset.before ?? "";
    lightboxAfter.src = button.dataset.after ?? "";
    lightboxBefore.alt = isEnglish ? `${label}, before processing` : `${label}，处理前`;
    lightboxAfter.alt = isEnglish ? `${label}, after processing` : `${label}，处理后`;
    demoLightbox.showModal();
  });
});

demoLightbox?.querySelector<HTMLButtonElement>("[data-demo-close]")?.addEventListener("click", () => demoLightbox.close());
demoLightbox?.addEventListener("click", (event) => {
  if (event.target === demoLightbox) demoLightbox.close();
});

const productDetails: Record<string, ProductInfo> = {
  sumr: {
    label: "MR · SupMR™",
    title: "SupMR 磁共振成像增强软件",
    description: "对符合 DICOM 3.0 标准的磁共振图像进行降噪处理，提高图像分辨率。",
    features: ["磁共振图像降噪", "提高图像分辨率", "供放射科和核医学科医师使用"],
  },
  supet: {
    label: "PET · SupPET™",
    title: "提升 PET 图像的可用性",
    description: "对符合 DICOM 3.0 标准的 PET 图像进行降噪处理，改善图像质量。",
    features: ["PET 图像降噪", "改善图像质量", "供放射科和核医学科医师使用"],
  },
  supct: {
    label: "CT · SupCT™",
    title: "让更多 CT 薄层影像可用",
    description: "处理符合 DICOM 3.0 标准的 CT 图像，提高图像分辨率并降低噪声。",
    features: ["CT 图像处理", "提高图像分辨率", "降低噪声"],
  },
};

if (page === "product-detail") {
  const productKey = new URLSearchParams(window.location.search).get("product") ?? "sumr";
  const product = isEnglish ? ({
    sumr: { label: "MR · SupMR™", title: "SupMR MRI image enhancement software", description: "Denoises MRI images that conform to DICOM 3.0 and improves image resolution.", features: ["MRI image denoising", "Improved image resolution", "For radiology and nuclear medicine physicians"] },
    supet: { label: "PET · SupPET™", title: "Improve PET image quality", description: "Denoises PET images that conform to DICOM 3.0 and improves image quality.", features: ["PET image denoising", "Improved image quality", "For radiology and nuclear medicine physicians"] },
    supct: { label: "CT · SupCT™", title: "Make CT image detail clearer", description: "Processes CT images that conform to DICOM 3.0, improves resolution, and reduces noise.", features: ["CT image processing", "Improved image resolution", "Noise reduction"] },
  } as Record<string, ProductInfo>)[productKey] ?? productDetails.sumr : productDetails[productKey] ?? productDetails.sumr;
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
  if (status) status.textContent = isEnglish ? "This demo form is not connected to a submission service." : "演示表单已填写，当前尚未连接真实发送服务。";
  supportForm.reset();
});

const storyTitle = new URLSearchParams(window.location.search).get("title");
if (storyTitle) {
  const title = document.querySelector<HTMLElement>("[data-story-title]");
  if (title) title.textContent = storyTitle;
}
