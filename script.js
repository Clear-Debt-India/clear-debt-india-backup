document.addEventListener("DOMContentLoaded", () => {
  // Set footer year automatically
  const yearEl = document.getElementById("currentYear");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  initMobileMenu();
  initEligibilityForm();
  initSavingsCalculator();
  initServiceModal();
  initFaqAccordion();
  initThemeSwitcher();
});

/* ================= HELPER: INDIAN CURRENCY FORMAT ================= */
let calcPrefillContext = null;

function formatINR(amount) {
  return "₹" + Math.round(amount).toLocaleString("en-IN");
}

function sanitizeIndianPhone(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return digits;
}

function isValidIndianPhone(phone) {
  return /^[6-9]\d{9}$/.test(sanitizeIndianPhone(phone));
}

async function submitLead(payload) {
  try {
    const response = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    let data = {};
    try {
      data = await response.json();
    } catch (e) {}

    if (!response.ok || !data.ok) {
      return {
        ok: false,
        error:
          data.error ||
          "Could not submit your request right now. Please call or WhatsApp us at +91 87439 34408."
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        "Network error while sending your request. Please check your connection or WhatsApp us at +91 87439 34408."
    };
  }
}

/* ================= HELPER: EXPERIMENTAL FEATURE GATE ================= */
function isExperimentalEnabled(flagName) {
  const host = window.location.hostname;
  const isProduction =
    host === "cleardebtindia.com" || host === "www.cleardebtindia.com";
  const params = new URLSearchParams(window.location.search);
  const hasGlobalFlag = params.get("preview") === "1";
  const hasFeatureFlag = flagName ? params.get(flagName) === "1" : false;

  return !isProduction || hasGlobalFlag || hasFeatureFlag;
}

/* ================= 1. MOBILE NAVIGATION ================= */
function initMobileMenu() {
  const toggleBtn = document.getElementById("menuToggle");
  const navMenu = document.getElementById("navMenu");

  if (!toggleBtn || !navMenu) return;

  function setMenuOpen(isOpen) {
    navMenu.classList.toggle("open", isOpen);
    toggleBtn.setAttribute("aria-expanded", String(isOpen));
  }

  toggleBtn.addEventListener("click", () => {
    setMenuOpen(!navMenu.classList.contains("open"));
  });

  // Close menu when a link is clicked
  navMenu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      setMenuOpen(false);
    });
  });

  document.addEventListener("click", (event) => {
    if (
      navMenu.classList.contains("open") &&
      !navMenu.contains(event.target) &&
      !toggleBtn.contains(event.target)
    ) {
      setMenuOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && navMenu.classList.contains("open")) {
      setMenuOpen(false);
      toggleBtn.focus();
    }
  });
}

/* ================= 2. ELIGIBILITY FORM ================= */
function initEligibilityForm() {
  const form = document.getElementById("eligibilityForm");
  const formWrapper = document.getElementById("eligibilityFormWrapper");
  const successBox = document.getElementById("eligibilitySuccess");
  const successMsg = document.getElementById("successMessage");
  const errorEl = document.getElementById("eligibilityError");
  const resetBtn = document.getElementById("resetEligibilityBtn");
  const submitBtn = document.getElementById("eligibilitySubmitBtn");
  const websiteInput = document.getElementById("eligibilityWebsite");

  if (!form) return;

  let isSubmitting = false;
  const defaultBtnText = submitBtn ? submitBtn.textContent.trim() : "Request Free Case Review";

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    errorEl.textContent = "";

    const fullName = document.getElementById("fullName").value.trim();
    const rawPhone = document.getElementById("phone").value;
    const phone = sanitizeIndianPhone(rawPhone);
    const debtBracket = document.getElementById("debtBracket").value;
    const loanType = document.getElementById("loanType").value;
    const harassmentInput = form.querySelector('input[name="harassment"]:checked');
    const harassment = harassmentInput ? harassmentInput.value : "No";
    const website = websiteInput ? websiteInput.value : "";

    if (fullName.length < 2) {
      errorEl.textContent = "Please enter your full name.";
      return;
    }

    if (!isValidIndianPhone(phone)) {
      errorEl.textContent = "Please enter a valid 10-digit Indian mobile number.";
      return;
    }

    if (!debtBracket || !loanType) {
      errorEl.textContent = "Please select your total debt range and loan type.";
      return;
    }

    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Submitting...";
    }

    const payload = {
      source: "eligibility",
      fullName,
      phone,
      debtBracket,
      loanType,
      harassment,
      website
    };

    if (calcPrefillContext) {
      payload.creditCardDebt = calcPrefillContext.creditCardDebt;
      payload.personalLoanDebt = calcPrefillContext.personalLoanDebt;
    }

    try {
      const result = await submitLead(payload);
      if (!result.ok) {
        errorEl.textContent = result.error;
        return;
      }

      const priorityText =
        harassment === "Yes"
          ? "Our Anti-Harassment desk has marked your case as priority."
          : "Our debt resolution advisor will review your details shortly.";

      successMsg.textContent = `Thank you, ${fullName}. We received your ${loanType} enquiry (${debtBracket}). ${priorityText} We will contact you at +91 ${phone}.`;

      calcPrefillContext = null;
      formWrapper.classList.add("hidden");
      successBox.classList.remove("hidden");
    } finally {
      isSubmitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = defaultBtnText;
      }
    }
  });

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      form.reset();
      errorEl.textContent = "";
      calcPrefillContext = null;
      successBox.classList.add("hidden");
      formWrapper.classList.remove("hidden");
    });
  }
}

/* ================= 3. DEBT CALCULATOR ================= */
function initSavingsCalculator() {
  const ccDebtSlider = document.getElementById("ccDebtSlider");
  const plDebtSlider = document.getElementById("plDebtSlider");
  const ccDebtDisplay = document.getElementById("ccDebtDisplay");
  const plDebtDisplay = document.getElementById("plDebtDisplay");
  const totalDebtDisplay = document.getElementById("totalDebtDisplay");
  const closureOutput = document.getElementById("estimatedClosure");
  const savingsOutput = document.getElementById("estimatedSavings");
  const donutFill = document.getElementById("savingsDonutFill");
  const donutSavingsText = document.getElementById("donutSavingsText");
  const barTotalLabel = document.getElementById("barTotalLabel");
  const barClosureLabel = document.getElementById("barClosureLabel");
  const barTotalFill = document.getElementById("barTotalFill");
  const barClosureFill = document.getElementById("barClosureFill");
  const calcPrefillBtn = document.getElementById("calcPrefillBtn");

  if (!ccDebtSlider || !plDebtSlider) return;

  const DONUT_RADIUS = 36;
  const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;
  if (donutFill) {
    donutFill.setAttribute(
      "stroke-dasharray",
      `${DONUT_CIRCUMFERENCE} ${DONUT_CIRCUMFERENCE}`
    );
  }

  function formatCompactDonutINR(amount) {
    if (amount >= 10000000) {
      return "₹" + (amount / 10000000).toFixed(2).replace(/\.?0+$/, "") + "Cr";
    }
    if (amount >= 1000000) {
      return "₹" + (amount / 100000).toFixed(1).replace(/\.0$/, "") + "L";
    }
    return formatINR(amount);
  }

  function updateCalculator() {
    const ccDebt = Number(ccDebtSlider.value);
    const plDebt = Number(plDebtSlider.value);
    const totalDebt = ccDebt + plDebt;
    const closureAmount = Math.round(totalDebt * 0.3);
    const savingsAmount = totalDebt - closureAmount;
    const ratioPct = totalDebt > 0 ? (closureAmount / totalDebt) * 100 : 0;

    if (ccDebtDisplay) ccDebtDisplay.textContent = formatINR(ccDebt);
    if (plDebtDisplay) plDebtDisplay.textContent = formatINR(plDebt);
    if (totalDebtDisplay) totalDebtDisplay.textContent = formatINR(totalDebt);
    if (closureOutput) closureOutput.textContent = formatINR(closureAmount);
    if (savingsOutput) savingsOutput.textContent = formatINR(savingsAmount);

    if (donutSavingsText) {
      donutSavingsText.textContent = formatCompactDonutINR(savingsAmount);
    }
    if (donutFill) {
      const offset = DONUT_CIRCUMFERENCE * (1 - ratioPct / 100);
      donutFill.setAttribute("stroke-dashoffset", String(offset));
    }

    if (barTotalLabel) barTotalLabel.textContent = formatINR(totalDebt);
    if (barClosureLabel) barClosureLabel.textContent = formatINR(closureAmount);
    if (barTotalFill) barTotalFill.style.width = totalDebt > 0 ? "100%" : "0%";
    if (barClosureFill) barClosureFill.style.width = `${ratioPct}%`;
  }

  function getDebtBracket(amount) {
    if (amount >= 2500000) return "₹25L+";
    if (amount >= 1000000) return "₹10L – ₹25L";
    if (amount >= 500000) return "₹5L – ₹10L";
    if (amount >= 300000) return "₹3L – ₹5L";
    return "₹1L – ₹3L";
  }

  if (calcPrefillBtn) {
    calcPrefillBtn.addEventListener("click", () => {
      const ccDebt = Number(ccDebtSlider.value);
      const plDebt = Number(plDebtSlider.value);
      const totalDebt = ccDebt + plDebt;
      const bracketSelect = document.getElementById("debtBracket");
      const loanTypeSelect = document.getElementById("loanType");
      const eligibilityCard = document.getElementById("eligibilityCard");
      const fullNameInput = document.getElementById("fullName");

      if (totalDebt > 0) {
        calcPrefillContext = {
          creditCardDebt: ccDebt,
          personalLoanDebt: plDebt
        };
        if (bracketSelect) {
          bracketSelect.value = getDebtBracket(totalDebt);
        }
        if (loanTypeSelect) {
          if (ccDebt > 0 && plDebt === 0) loanTypeSelect.value = "Credit Card";
          else if (plDebt > 0 && ccDebt === 0) {
            loanTypeSelect.value = "Personal Loan";
          } else {
            loanTypeSelect.value = "Both Personal & Credit Card";
          }
        }
      } else {
        calcPrefillContext = null;
      }
      if (eligibilityCard) {
        eligibilityCard.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      if (fullNameInput) {
        setTimeout(() => fullNameInput.focus({ preventScroll: true }), 450);
      }
    });
  }

  ccDebtSlider.addEventListener("input", updateCalculator);
  plDebtSlider.addEventListener("input", updateCalculator);

  // Initial render
  updateCalculator();
}

/* ================= 4. SERVICE ENQUIRY MODAL ================= */
function initServiceModal() {
  const modal = document.getElementById("serviceModal");
  const openBtns = document.querySelectorAll(".open-modal-btn");
  const closeBtn = document.getElementById("closeModalBtn");
  const doneBtn = document.getElementById("modalDoneBtn");
  const modalForm = document.getElementById("modalForm");
  const modalFormWrapper = document.getElementById("modalFormWrapper");
  const modalSuccess = document.getElementById("modalSuccess");
  const modalSuccessText = document.getElementById("modalSuccessText");
  const modalServiceInput = document.getElementById("modalService");
  const modalError = document.getElementById("modalError");
  const modalSubmitBtn = document.getElementById("modalSubmitBtn");
  const modalWebsiteInput = document.getElementById("modalWebsite");
  const modalNameInput = document.getElementById("modalName");

  if (!modal) return;

  let isSubmitting = false;
  let lastTriggerEl = null;
  const defaultBtnText = modalSubmitBtn ? modalSubmitBtn.textContent.trim() : "Request Callback";

  function getFocusableElements() {
    return Array.from(
      modal.querySelectorAll(
        'button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), a[href]'
      )
    ).filter((el) => el.offsetParent !== null);
  }

  function openModal(serviceName, triggerEl) {
    lastTriggerEl = triggerEl || null;
    modalForm.reset();
    modalError.textContent = "";
    modalServiceInput.value = serviceName;
    modalFormWrapper.classList.remove("hidden");
    modalSuccess.classList.add("hidden");
    modal.classList.remove("hidden");
    document.body.classList.add("modal-open");
    if (modalNameInput) {
      setTimeout(() => modalNameInput.focus(), 50);
    }
  }

  function closeModal() {
    modal.classList.add("hidden");
    document.body.classList.remove("modal-open");
    if (lastTriggerEl && typeof lastTriggerEl.focus === "function") {
      lastTriggerEl.focus();
    }
    lastTriggerEl = null;
  }

  openBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      openModal(btn.dataset.service || "General Debt Consultation", btn);
    });
  });

  closeBtn.addEventListener("click", closeModal);
  doneBtn.addEventListener("click", closeModal);

  // Close on backdrop click
  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeModal();
    }
  });

  // Close on Escape key & trap Tab focus
  document.addEventListener("keydown", (event) => {
    if (modal.classList.contains("hidden")) return;

    if (event.key === "Escape") {
      closeModal();
      return;
    }

    if (event.key === "Tab") {
      const focusable = getFocusableElements();
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  modalForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    modalError.textContent = "";

    const name = modalNameInput.value.trim();
    const phone = sanitizeIndianPhone(document.getElementById("modalPhone").value);
    const service = modalServiceInput.value;
    const website = modalWebsiteInput ? modalWebsiteInput.value : "";

    if (name.length < 2) {
      modalError.textContent = "Please enter your name.";
      return;
    }

    if (!isValidIndianPhone(phone)) {
      modalError.textContent = "Please enter a valid 10-digit Indian mobile number.";
      return;
    }

    isSubmitting = true;
    if (modalSubmitBtn) {
      modalSubmitBtn.disabled = true;
      modalSubmitBtn.textContent = "Submitting...";
    }

    try {
      const result = await submitLead({
        source: "service_modal",
        fullName: name,
        phone,
        service,
        website
      });

      if (!result.ok) {
        modalError.textContent = result.error;
        return;
      }

      modalSuccessText.textContent = `Thanks ${name}! Our advisor for "${service}" will call you on +91 ${phone} shortly.`;
      modalFormWrapper.classList.add("hidden");
      modalSuccess.classList.remove("hidden");
      if (doneBtn) doneBtn.focus();
    } finally {
      isSubmitting = false;
      if (modalSubmitBtn) {
        modalSubmitBtn.disabled = false;
        modalSubmitBtn.textContent = defaultBtnText;
      }
    }
  });
}

/* ================= 5. FAQ ACCORDION ================= */
function initFaqAccordion() {
  const items = document.querySelectorAll("#faqAccordion .accordion-item");

  items.forEach((item) => {
    const trigger = item.querySelector(".accordion-trigger");
    const icon = item.querySelector(".accordion-icon");

    trigger.addEventListener("click", () => {
      const isOpen = item.classList.contains("open");

      // Close all items first for clean single-open behavior
      items.forEach((otherItem) => {
        otherItem.classList.remove("open");
        otherItem.querySelector(".accordion-trigger").setAttribute("aria-expanded", "false");
        otherItem.querySelector(".accordion-icon").textContent = "+";
      });

      if (!isOpen) {
        item.classList.add("open");
        trigger.setAttribute("aria-expanded", "true");
        icon.textContent = "−";
      }
    });
  });
}

/* ================= 6. LIVE THEME SWITCHER ================= */
function initThemeSwitcher() {
  const root = document.documentElement;
  const switcher = document.getElementById("themeSwitcher");
  const toggleBtn = document.getElementById("themeToggleBtn");
  const closeBtn = document.getElementById("closeThemePanel");
  const panel = document.getElementById("themePanel");
  const presetBtns = document.querySelectorAll("[data-theme-choice]");
  const primaryPicker = document.getElementById("customPrimaryPicker");
  const accentPicker = document.getElementById("customAccentPicker");
  const surfaceBtns = document.querySelectorAll("#customSurfaceToggle .mode-btn");
  const copyBtn = document.getElementById("copyThemeCssBtn");
  const resetBtn = document.getElementById("resetThemeBtn");
  const feedbackEl = document.getElementById("themeFeedback");

  if (!switcher || !toggleBtn || !panel) return;

  if (!isExperimentalEnabled("theme-test")) {
    switcher.classList.add("hidden");
    return;
  }

  switcher.classList.remove("hidden");

  const THEME_KEY = "cleardebt-theme";
  const CUSTOM_KEY = "cleardebt-custom-theme";
  const DEFAULT_THEME = "navy-emerald";

  const PRESET_COLORS = {
    "navy-emerald": { primary: "#0b1f3a", accent: "#10b981", surface: "light" },
    "slate-sapphire": { primary: "#0f172a", accent: "#3b82f6", surface: "light" },
    "forest-gold": { primary: "#112a22", accent: "#d97706", surface: "light" },
    "charcoal-coral": { primary: "#18181b", accent: "#f97316", surface: "light" },
    "indigo-cyan": { primary: "#1e1b4b", accent: "#06b6d4", surface: "light" },
    "midnight-dark": { primary: "#0b1120", accent: "#10b981", surface: "dark" }
  };

  const CUSTOM_VARS = [
    "--navy",
    "--navy-light",
    "--teal",
    "--emerald",
    "--emerald-dark",
    "--btn-primary-bg",
    "--btn-primary-hover",
    "--accent-contrast",
    "--bg-body",
    "--bg-alt",
    "--bg-surface",
    "--bg-header",
    "--bg-input",
    "--surface-dark",
    "--surface-dark-light",
    "--text-main",
    "--text-heading",
    "--text-muted",
    "--outline-btn-color",
    "--toggle-active-bg",
    "--toggle-active-text",
    "--border",
    "--border-input",
    "--accent-soft",
    "--accent-border",
    "--badge-text",
    "--highlight-label",
    "--focus-ring",
    "--overlay-bg"
  ];

  let customSurface = "light";
  let feedbackTimer = null;

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const value = parseInt(clean, 16);
    return {
      r: (value >> 16) & 255,
      g: (value >> 8) & 255,
      b: value & 255
    };
  }

  function shiftHex(hex, amount) {
    const { r, g, b } = hexToRgb(hex);
    const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
    const mix = (channel) =>
      amount >= 0
        ? clamp(channel + (255 - channel) * amount)
        : clamp(channel * (1 + amount));
    const toHex = (n) => n.toString(16).padStart(2, "0");
    return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
  }

  function rgba(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getContrastText(hex) {
    const { r, g, b } = hexToRgb(hex);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.6 ? "#0F172A" : "#FFFFFF";
  }

  function showFeedback(message) {
    if (!feedbackEl) return;
    feedbackEl.textContent = message;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      feedbackEl.textContent = "";
    }, 2200);
  }

  function clearCustomVars() {
    CUSTOM_VARS.forEach((varName) => root.style.removeProperty(varName));
  }

  function updatePresetUI(activeTheme) {
    presetBtns.forEach((btn) => {
      const isActive = btn.dataset.themeChoice === activeTheme;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });
  }

  function updateSurfaceUI(surface) {
    customSurface = surface;
    surfaceBtns.forEach((btn) => {
      const isActive = btn.dataset.surface === surface;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });
  }

  function applyPreset(themeName, save = true) {
    clearCustomVars();
    root.setAttribute("data-theme", themeName);
    updatePresetUI(themeName);

    const meta = PRESET_COLORS[themeName];
    if (meta) {
      primaryPicker.value = meta.primary;
      accentPicker.value = meta.accent;
      updateSurfaceUI(meta.surface);
    }

    if (save) {
      try {
        localStorage.setItem(THEME_KEY, themeName);
      } catch (e) {}
    }
  }

  function buildCustomVars(primary, accent, surface) {
    const isDark = surface === "dark";
    const primaryLight = shiftHex(primary, 0.14);
    const accentDark = shiftHex(accent, -0.2);
    const accentLight = shiftHex(accent, 0.45);
    const accentLighter = shiftHex(accent, 0.6);

    return {
      "--navy": primary,
      "--navy-light": primaryLight,
      "--teal": isDark ? accentLight : accentDark,
      "--emerald": accent,
      "--emerald-dark": accentDark,
      "--btn-primary-bg": accent,
      "--btn-primary-hover": accentDark,
      "--accent-contrast": getContrastText(accent),
      "--bg-body": isDark ? "#0B1120" : "#FFFFFF",
      "--bg-alt": isDark ? "#0F172A" : "#F4F7FA",
      "--bg-surface": isDark ? "#162033" : "#FFFFFF",
      "--bg-header": isDark ? "#0D1526" : "#FFFFFF",
      "--bg-input": isDark ? "#0F172A" : "#FFFFFF",
      "--surface-dark": isDark ? shiftHex(primary, -0.25) : primary,
      "--surface-dark-light": isDark ? shiftHex(primary, 0.08) : primaryLight,
      "--text-main": isDark ? "#E2E8F0" : "#1E293B",
      "--text-heading": isDark ? "#F8FAFC" : primary,
      "--text-muted": isDark ? "#94A3B8" : "#526277",
      "--outline-btn-color": isDark ? accentLight : primary,
      "--toggle-active-bg": isDark ? accent : primary,
      "--toggle-active-text": isDark ? getContrastText(accent) : "#FFFFFF",
      "--border": isDark ? "#25324A" : "#DCE4EE",
      "--border-input": isDark ? "#334155" : "#CBD5E1",
      "--accent-soft": rgba(accent, 0.18),
      "--accent-border": rgba(accent, 0.45),
      "--badge-text": accentLight,
      "--highlight-label": accentLighter,
      "--focus-ring": rgba(accent, 0.22),
      "--overlay-bg": isDark ? "rgba(2, 6, 23, 0.78)" : rgba(primary, 0.65)
    };
  }

  function applyCustom(primary, accent, surface, save = true) {
    const vars = buildCustomVars(primary, accent, surface);
    root.setAttribute("data-theme", surface === "dark" ? "midnight-dark" : "navy-emerald");
    Object.entries(vars).forEach(([key, val]) => {
      root.style.setProperty(key, val);
    });
    updatePresetUI("");
    updateSurfaceUI(surface);
    primaryPicker.value = primary;
    accentPicker.value = accent;

    if (save) {
      try {
        localStorage.setItem(THEME_KEY, "custom");
        localStorage.setItem(
          CUSTOM_KEY,
          JSON.stringify({ primary, accent, surface })
        );
      } catch (e) {}
    }
  }

  function setPanelOpen(isOpen) {
    panel.classList.toggle("hidden", !isOpen);
    toggleBtn.setAttribute("aria-expanded", String(isOpen));
  }

  toggleBtn.addEventListener("click", () => {
    const willOpen = panel.classList.contains("hidden");
    setPanelOpen(willOpen);
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", () => setPanelOpen(false));
  }

  document.addEventListener("click", (event) => {
    if (!panel.classList.contains("hidden") && !switcher.contains(event.target)) {
      setPanelOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.classList.contains("hidden")) {
      setPanelOpen(false);
      toggleBtn.focus();
    }
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyPreset(btn.dataset.themeChoice, true);
      showFeedback(`Applied ${btn.querySelector(".swatch-label").textContent}`);
    });
  });

  const handleCustomChange = () => {
    applyCustom(primaryPicker.value, accentPicker.value, customSurface, true);
  };

  primaryPicker.addEventListener("input", handleCustomChange);
  accentPicker.addEventListener("input", handleCustomChange);

  surfaceBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyCustom(primaryPicker.value, accentPicker.value, btn.dataset.surface, true);
    });
  });

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      try {
        localStorage.removeItem(CUSTOM_KEY);
      } catch (e) {}
      applyPreset(DEFAULT_THEME, true);
      showFeedback("Reset to default theme");
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const computed = getComputedStyle(root);
      const cssLines = CUSTOM_VARS.map(
        (varName) => `  ${varName}: ${computed.getPropertyValue(varName).trim()};`
      );
      const cssBlock = `:root {\n${cssLines.join("\n")}\n}`;

      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(cssBlock);
        } else {
          const area = document.createElement("textarea");
          area.value = cssBlock;
          document.body.appendChild(area);
          area.select();
          document.execCommand("copy");
          area.remove();
        }
        showFeedback("CSS variables copied!");
      } catch (e) {
        showFeedback("Could not copy automatically");
      }
    });
  }

  // Restore saved theme on load
  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === "custom") {
      const savedCustom = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "null");
      if (savedCustom && savedCustom.primary && savedCustom.accent) {
        applyCustom(
          savedCustom.primary,
          savedCustom.accent,
          savedCustom.surface || "light",
          false
        );
        return;
      }
    }
    if (savedTheme && PRESET_COLORS[savedTheme]) {
      applyPreset(savedTheme, false);
      return;
    }
  } catch (e) {}

  applyPreset(DEFAULT_THEME, false);
}