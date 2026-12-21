(function () {
  "use strict";

  const data = window.KTCT_DATA;
  if (!data || !Array.isArray(data.sections)) {
    console.error("Không tìm thấy dữ liệu KTCT_DATA trong data.js");
    return;
  }

  // State (no localStorage or progress tracking as requested)
  const state = {
    openSectionId: null,
    activeSectionId: null,
    mode: "home", // "home" | "preview" | "quiz"
    submitted: false,
  };

  // DOM Elements
  const screenHome = document.getElementById("screen-home");
  const screenStudy = document.getElementById("screen-study");
  const sectionListEl = document.getElementById("section-list");
  const btnBack = document.getElementById("btn-back");
  const studyShortTitleEl = document.getElementById("study-short-title");
  const studyModePillEl = document.getElementById("study-mode-pill");
  const studyFullTitleEl = document.getElementById("study-full-title");
  const studyContentEl = document.getElementById("study-content");
  const studyFooterEl = document.getElementById("study-footer");

  /**
   * Render Home Screen: 10 Accordion Buttons ("Nội dung 1" .. "Nội dung 10")
   */
  function renderHomeList() {
    sectionListEl.innerHTML = "";

    data.sections.forEach((sec, index) => {
      const item = document.createElement("div");
      item.className = "accordion-item" + (state.openSectionId === sec.id ? " is-open" : "");
      item.dataset.id = String(sec.id);
      item.dataset.tone = String(index % 5);
      item.setAttribute("role", "listitem");

      const panelId = `acc-panel-${sec.id}`;
      const triggerId = `acc-trigger-${sec.id}`;

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.id = triggerId;
      trigger.className = "accordion-trigger";
      trigger.setAttribute("aria-expanded", state.openSectionId === sec.id ? "true" : "false");
      trigger.setAttribute("aria-controls", panelId);

      const left = document.createElement("span");
      left.className = "accordion-trigger-left";

      const chip = document.createElement("span");
      chip.className = "accordion-num-chip";
      chip.textContent = String(sec.id);

      const label = document.createElement("span");
      label.textContent = sec.shortTitle;

      left.appendChild(chip);
      left.appendChild(label);

      const chevron = document.createElement("span");
      chevron.className = "accordion-chevron";
      chevron.setAttribute("aria-hidden", "true");
      chevron.textContent = "▾";

      trigger.appendChild(left);
      trigger.appendChild(chevron);

      trigger.addEventListener("click", () => toggleAccordion(sec.id));

      // Accordion expandable panel
      const panel = document.createElement("div");
      panel.id = panelId;
      panel.className = "accordion-panel";
      panel.setAttribute("role", "region");
      panel.setAttribute("aria-labelledby", triggerId);

      const panelInner = document.createElement("div");
      panelInner.className = "accordion-panel-inner";

      const body = document.createElement("div");
      body.className = "accordion-body";

      const fullTitle = document.createElement("p");
      fullTitle.className = "accordion-full-title";
      fullTitle.textContent = sec.fullTitle;

      const actions = document.createElement("div");
      actions.className = "accordion-actions";

      const btnPreview = document.createElement("button");
      btnPreview.type = "button";
      btnPreview.className = "button btn-preview";
      btnPreview.textContent = "Xem qua trước bài";
      btnPreview.addEventListener("click", () => openStudyMode(sec.id, "preview"));

      const btnStart = document.createElement("button");
      btnStart.type = "button";
      btnStart.className = "button btn-start";
      btnStart.textContent = "Bắt đầu làm bài";
      btnStart.addEventListener("click", () => openStudyMode(sec.id, "quiz"));

      actions.appendChild(btnPreview);
      actions.appendChild(btnStart);

      body.appendChild(fullTitle);
      body.appendChild(actions);
      panelInner.appendChild(body);
      panel.appendChild(panelInner);

      item.appendChild(trigger);
      item.appendChild(panel);
      sectionListEl.appendChild(item);
    });
  }

  /**
   * Toggle Accordion in-place smoothly without full DOM rebuild
   */
  function toggleAccordion(sectionId) {
    state.openSectionId = state.openSectionId === sectionId ? null : sectionId;
    const items = sectionListEl.querySelectorAll(".accordion-item");
    items.forEach((el) => {
      const id = Number(el.dataset.id);
      const isOpen = id === state.openSectionId;
      el.classList.toggle("is-open", isOpen);
      const btn = el.querySelector(".accordion-trigger");
      if (btn) {
        btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      }
    });
  }

  /**
   * Build inline segments into container (either Preview mode or Fill-in-the-blank Quiz mode)
   */
  function appendSegments(container, segments, mode, blankCounterRef) {
    segments.forEach((seg) => {
      if (seg.type === "text") {
        container.appendChild(document.createTextNode(seg.value));
      } else if (seg.type === "blank") {
        if (mode === "preview") {
          const span = document.createElement("span");
          span.className = "kw-red";
          span.textContent = seg.value;
          container.appendChild(span);
        } else {
          blankCounterRef.count += 1;
          const wrap = document.createElement("span");
          wrap.className = "blank-wrap";

          const input = document.createElement("input");
          input.type = "text";
          input.className = "blank-input";
          input.dataset.answer = seg.value;
          input.dataset.baseLen = String(seg.value.length);
          input.style.setProperty("--len", String(seg.value.length));
          input.setAttribute("aria-label", `Ô điền từ số ${blankCounterRef.count}`);
          input.setAttribute("autocomplete", "off");
          input.setAttribute("autocorrect", "off");
          input.setAttribute("autocapitalize", "off");
          input.setAttribute("spellcheck", "false");

          // Expand input slightly if learner types longer text than the target answer
          input.addEventListener("input", () => {
            const baseLen = Number(input.dataset.baseLen) || 6;
            const dynamicLen = Math.max(baseLen, input.value.length);
            input.style.setProperty("--len", String(dynamicLen));
          });

          // Press Enter to move smoothly to the next blank
          input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const allInputs = Array.from(studyContentEl.querySelectorAll(".blank-input"));
              const idx = allInputs.indexOf(input);
              if (idx >= 0 && idx + 1 < allInputs.length) {
                allInputs[idx + 1].focus();
              } else {
                input.blur();
              }
            }
          });

          wrap.appendChild(input);
          container.appendChild(wrap);
        }
      }
    });
  }

  /**
   * Render comparison table (e.g. Nội dung 6: Tích tụ TB vs Tập trung TB)
   */
  function createTableElement(block, mode, blankCounterRef) {
    const wrap = document.createElement("div");
    wrap.className = "table-wrap";

    const table = document.createElement("table");
    table.className = "compare-table";

    const colgroup = document.createElement("colgroup");
    const col0 = document.createElement("col");
    col0.className = "col-criterion";
    const col1 = document.createElement("col");
    col1.className = "col-compare";
    const col2 = document.createElement("col");
    col2.className = "col-compare";
    colgroup.appendChild(col0);
    colgroup.appendChild(col1);
    colgroup.appendChild(col2);
    table.appendChild(colgroup);

    if (block.rows.length > 0) {
      const thead = document.createElement("thead");
      const trHead = document.createElement("tr");
      block.rows[0].forEach((cellSegs) => {
        const th = document.createElement("th");
        th.scope = "col";
        appendSegments(th, cellSegs, mode, blankCounterRef);
        trHead.appendChild(th);
      });
      thead.appendChild(trHead);
      table.appendChild(thead);
    }

    if (block.rows.length > 1) {
      const tbody = document.createElement("tbody");
      block.rows.slice(1).forEach((rowCells) => {
        const tr = document.createElement("tr");
        rowCells.forEach((cellSegs, colIdx) => {
          const td = document.createElement("td");
          if (colIdx === 0) {
            td.className = "cell-criterion";
          }
          appendSegments(td, cellSegs, mode, blankCounterRef);
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
    }

    wrap.appendChild(table);
    return wrap;
  }

  /**
   * Open Screen 2A ("preview") or Screen 2B ("quiz")
   */
  function openStudyMode(sectionId, mode) {
    const sec = data.sections.find((s) => s.id === sectionId);
    if (!sec) return;

    state.activeSectionId = sectionId;
    state.openSectionId = sectionId;
    state.mode = mode;
    state.submitted = false;

    studyShortTitleEl.textContent = sec.shortTitle;
    studyFullTitleEl.textContent = sec.fullTitle;
    updateModePill();

    // Render blocks
    studyContentEl.innerHTML = "";
    const blankCounterRef = { count: 0 };

    sec.blocks.forEach((block) => {
      if (block.type === "heading_major") {
        const h = document.createElement("div");
        h.className = "block-heading-major";

        const dot = document.createElement("span");
        dot.className = "heading-bullet-dot";
        dot.setAttribute("aria-hidden", "true");
        dot.textContent = block.prefix || "•";

        const txt = document.createElement("span");
        txt.textContent = block.text;

        h.appendChild(dot);
        h.appendChild(txt);
        studyContentEl.appendChild(h);
      } else if (block.type === "heading_sub") {
        const sub = document.createElement("div");
        sub.className = "block-heading-sub";
        sub.textContent = block.text;
        studyContentEl.appendChild(sub);
      } else if (block.type === "paragraph") {
        const p = document.createElement("p");
        p.className = `block-p level-${block.level || "dash"}`;
        appendSegments(p, block.segments, mode, blankCounterRef);
        studyContentEl.appendChild(p);
      } else if (block.type === "table") {
        const tbl = createTableElement(block, mode, blankCounterRef);
        studyContentEl.appendChild(tbl);
      }
    });

    renderStudyFooter();

    screenHome.classList.add("is-hidden");
    screenStudy.classList.remove("is-hidden");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function updateModePill() {
    studyModePillEl.classList.remove("is-preview", "is-quiz", "is-submitted");
    if (state.mode === "preview") {
      studyModePillEl.textContent = "Xem trước";
      studyModePillEl.classList.add("is-preview");
    } else if (state.submitted) {
      studyModePillEl.textContent = "Đã nộp bài";
      studyModePillEl.classList.add("is-submitted");
    } else {
      studyModePillEl.textContent = "Đục lỗ";
      studyModePillEl.classList.add("is-quiz");
    }
  }

  function renderStudyFooter() {
    studyFooterEl.innerHTML = "";

    if (state.mode === "preview") {
      // Màn hình 2A: Cuối trang có nút "Bắt đầu làm bài" để chuyển thẳng sang chế độ đục lỗ
      const btnStart = document.createElement("button");
      btnStart.type = "button";
      btnStart.className = "button btn-start";
      btnStart.textContent = "Bắt đầu làm bài";
      btnStart.addEventListener("click", () => {
        openStudyMode(state.activeSectionId, "quiz");
      });
      studyFooterEl.appendChild(btnStart);
    } else if (state.mode === "quiz" && !state.submitted) {
      // Màn hình 2B (đang làm bài): Nút "Nộp bài"
      const btnSubmit = document.createElement("button");
      btnSubmit.type = "button";
      btnSubmit.id = "btn-submit-quiz";
      btnSubmit.className = "button btn-start";
      btnSubmit.textContent = "Nộp bài";
      btnSubmit.addEventListener("click", handleSubmitQuiz);
      studyFooterEl.appendChild(btnSubmit);
    } else {
      // Màn hình 2B (đã nộp bài): 2 nút "Làm lại bài này" & "Chọn nội dung khác"
      const dual = document.createElement("div");
      dual.className = "footer-dual-actions";

      const btnRetry = document.createElement("button");
      btnRetry.type = "button";
      btnRetry.className = "button btn-start";
      btnRetry.textContent = "Làm lại bài này";
      btnRetry.addEventListener("click", () => {
        openStudyMode(state.activeSectionId, "quiz");
      });

      const btnChooseOther = document.createElement("button");
      btnChooseOther.type = "button";
      btnChooseOther.className = "button btn-secondary";
      btnChooseOther.textContent = "Chọn nội dung khác";
      btnChooseOther.addEventListener("click", goHome);

      dual.appendChild(btnRetry);
      dual.appendChild(btnChooseOther);
      studyFooterEl.appendChild(dual);
    }
  }

  /**
   * Handle Quiz Submission:
   * - No scoring or right/wrong grading
   * - Reveal exact answer in parentheses `(đáp án chính xác)` (#DC2626, bold 700) right next to each input
   * - Lock inputs while preserving user's typed text for self-comparison
   */
  function handleSubmitQuiz() {
    if (state.submitted) return;
    state.submitted = true;
    updateModePill();

    const wraps = studyContentEl.querySelectorAll(".blank-wrap");
    wraps.forEach((wrap) => {
      const input = wrap.querySelector(".blank-input");
      if (!input) return;

      input.readOnly = true;
      input.setAttribute("aria-readonly", "true");
      input.classList.add("is-submitted");

      if (!wrap.querySelector(".blank-answer")) {
        const ans = document.createElement("span");
        ans.className = "blank-answer";
        ans.textContent = `(${input.dataset.answer || ""})`;
        wrap.appendChild(ans);
      }
    });

    renderStudyFooter();
  }

  function goHome() {
    state.mode = "home";
    state.submitted = false;
    renderHomeList();
    screenStudy.classList.add("is-hidden");
    screenHome.classList.remove("is-hidden");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  btnBack.addEventListener("click", goHome);

  // Initialize Home Screen
  renderHomeList();
})();
