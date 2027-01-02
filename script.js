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
  initTestimonialsSlider();
  initFaqAccordion();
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

/* ================= 5. TESTIMONIALS SLIDER ================= */
function initTestimonialsSlider() {
  const slider = document.getElementById("testimonialsSlider");
  const viewport = document.getElementById("testimonialViewport");
  const track = document.getElementById("testimonialTrack");
  const dotsWrap = document.getElementById("testimonialDots");
  const prevBtn = document.getElementById("testimonialPrev");
  const nextBtn = document.getElementById("testimonialNext");
  const counterEl = document.getElementById("testimonialCounter");
  const progressBar = document.getElementById("testimonialProgressBar");

  if (!slider || !viewport || !track) return;

  const slides = Array.from(track.querySelectorAll(".testimonial-card"));
  const totalSlides = slides.length;
  if (totalSlides === 0) return;

  const AUTOPLAY_DELAY = 7000;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let currentIndex = 0;
  let perView = getPerView();
  let maxIndex = Math.max(0, totalSlides - perView);
  let autoplayTimer = null;
  let isPaused = false;
  let isDragging = false;
  let pointerPending = false;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let dragDeltaX = 0;
  let activePointerId = null;
  let baseTranslateX = 0;

  function getPerView() {
    return window.innerWidth > 960 ? 2 : 1;
  }

  function getStepWidth() {
    if (slides.length === 0) return 0;
    const style = window.getComputedStyle(track);
    const gap = parseFloat(style.gap || style.columnGap || "0") || 0;
    return slides[0].getBoundingClientRect().width + gap;
  }

  function pad(num) {
    return String(num).padStart(2, "0");
  }

  function renderDots() {
    if (!dotsWrap) return;
    dotsWrap.innerHTML = "";
    const pageCount = maxIndex + 1;
    for (let i = 0; i < pageCount; i += 1) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "slider-dot";
      dot.setAttribute("role", "tab");
      dot.setAttribute(
        "aria-label",
        perView > 1
          ? `Show testimonials ${i + 1} to ${Math.min(i + perView, totalSlides)}`
          : `Show testimonial ${i + 1} of ${totalSlides}`
      );
      dot.setAttribute("aria-selected", String(i === currentIndex));
      dot.addEventListener("click", () => {
        goTo(i);
        restartAutoplay();
      });
      dotsWrap.appendChild(dot);
    }
  }

  function updateUI(animate = true) {
    const step = getStepWidth();
    baseTranslateX = -currentIndex * step;
    if (!animate) {
      track.classList.add("is-dragging");
    }
    track.style.transform = `translate3d(${baseTranslateX}px, 0, 0)`;
    if (!animate) {
      track.offsetHeight;
      track.classList.remove("is-dragging");
    }

    if (counterEl) {
      if (perView > 1 && totalSlides > 1) {
        const start = currentIndex + 1;
        const end = Math.min(currentIndex + perView, totalSlides);
        counterEl.textContent = `${pad(start)}–${pad(end)} / ${pad(totalSlides)}`;
      } else {
        counterEl.textContent = `${pad(currentIndex + 1)} / ${pad(totalSlides)}`;
      }
    }

    if (dotsWrap) {
      const dots = dotsWrap.querySelectorAll(".slider-dot");
      dots.forEach((dot, idx) => {
        dot.setAttribute("aria-selected", String(idx === currentIndex));
      });
    }

    if (progressBar) {
      const pct = maxIndex > 0 ? ((currentIndex + 1) / (maxIndex + 1)) * 100 : 100;
      progressBar.style.width = `${pct}%`;
    }

    slides.forEach((slide, idx) => {
      const isVisible = idx >= currentIndex && idx < currentIndex + perView;
      slide.setAttribute("aria-hidden", String(!isVisible));
    });
  }

  function goTo(index) {
    if (maxIndex === 0) {
      currentIndex = 0;
    } else if (index > maxIndex) {
      currentIndex = 0;
    } else if (index < 0) {
      currentIndex = maxIndex;
    } else {
      currentIndex = index;
    }
    updateUI(true);
  }

  function stopAutoplay() {
    if (autoplayTimer) {
      clearInterval(autoplayTimer);
      autoplayTimer = null;
    }
  }

  function startAutoplay() {
    stopAutoplay();
    if (prefersReducedMotion.matches || isPaused || maxIndex === 0 || document.hidden) return;
    autoplayTimer = setInterval(() => {
      goTo(currentIndex + 1);
    }, AUTOPLAY_DELAY);
  }

  function restartAutoplay() {
    stopAutoplay();
    startAutoplay();
  }

  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      goTo(currentIndex - 1);
      restartAutoplay();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      goTo(currentIndex + 1);
      restartAutoplay();
    });
  }

  slider.addEventListener("mouseenter", () => {
    isPaused = true;
    stopAutoplay();
  });

  slider.addEventListener("mouseleave", () => {
    isPaused = false;
    startAutoplay();
  });

  slider.addEventListener("focusin", () => {
    isPaused = true;
    stopAutoplay();
  });

  slider.addEventListener("focusout", (event) => {
    if (!slider.contains(event.relatedTarget)) {
      isPaused = false;
      startAutoplay();
    }
  });

  slider.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goTo(currentIndex - 1);
      restartAutoplay();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goTo(currentIndex + 1);
      restartAutoplay();
    }
  });

  // Pointer drag / swipe support
  track.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointerPending = true;
    isDragging = false;
    activePointerId = event.pointerId;
    pointerStartX = event.clientX;
    pointerStartY = event.clientY;
    dragDeltaX = 0;
    baseTranslateX = -currentIndex * getStepWidth();
  });

  window.addEventListener("pointermove", (event) => {
    if ((!pointerPending && !isDragging) || event.pointerId !== activePointerId) return;
    const dx = event.clientX - pointerStartX;
    const dy = event.clientY - pointerStartY;

    if (pointerPending) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        pointerPending = false;
        activePointerId = null;
        return;
      }
      pointerPending = false;
      isDragging = true;
      track.classList.add("is-dragging");
      stopAutoplay();
    }

    dragDeltaX = dx;
    const dampened =
      (currentIndex === 0 && dragDeltaX > 0) ||
      (currentIndex === maxIndex && dragDeltaX < 0)
        ? dragDeltaX * 0.25
        : dragDeltaX;
    track.style.transform = `translate3d(${baseTranslateX + dampened}px, 0, 0)`;
  });

  function finishDrag(event) {
    if (event && event.pointerId !== activePointerId) return;
    if (pointerPending) {
      pointerPending = false;
      activePointerId = null;
      return;
    }
    if (!isDragging) return;
    isDragging = false;
    activePointerId = null;
    track.classList.remove("is-dragging");

    const threshold = Math.min(90, viewport.getBoundingClientRect().width * 0.16);
    if (dragDeltaX < -threshold) {
      goTo(currentIndex + 1);
    } else if (dragDeltaX > threshold) {
      goTo(currentIndex - 1);
    } else {
      updateUI(true);
    }
    dragDeltaX = 0;
    startAutoplay();
  }

  window.addEventListener("pointerup", finishDrag);
  window.addEventListener("pointercancel", finishDrag);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopAutoplay();
    } else {
      startAutoplay();
    }
  });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const nextPerView = getPerView();
      const viewChanged = nextPerView !== perView;
      perView = nextPerView;
      maxIndex = Math.max(0, totalSlides - perView);
      if (currentIndex > maxIndex) {
        currentIndex = maxIndex;
      }
      if (viewChanged) {
        renderDots();
      }
      updateUI(false);
    }, 100);
  });

  renderDots();
  updateUI(false);
  startAutoplay();
}

/* ================= 6. FAQ ACCORDION ================= */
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
