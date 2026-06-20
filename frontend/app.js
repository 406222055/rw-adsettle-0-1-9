const form = document.querySelector("#quoteForm");
const list = document.querySelector("#campaignList");
const template = document.querySelector("#campaignTemplate");
const message = document.querySelector("#message");
const refreshBtn = document.querySelector("#refreshBtn");
const quotePreview = document.querySelector("#quotePreview");
const filterForm = document.querySelector("#filterForm");
const viewBtns = document.querySelectorAll(".view-btn");
const timelineView = document.querySelector("#timelineView");
const timelineGrid = document.querySelector("#timelineGrid");
const timelineTitle = document.querySelector("#timelineTitle");
const prevMonthBtn = document.querySelector("#prevMonthBtn");
const nextMonthBtn = document.querySelector("#nextMonthBtn");
const todayBtn = document.querySelector("#todayBtn");
const summaryOverlay = document.querySelector("#summaryOverlay");
const summaryCard = document.querySelector(".summary-card");

const money = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });
const number = new Intl.NumberFormat("zh-CN");

const statusLabels = {
  quoted: "已报价",
  executing: "执行中",
  settlement_pending: "待确认结算",
  settled: "已结算"
};

const state = {
  allCampaigns: [],
  currentView: "list",
  viewMonth: startOfMonth(new Date()),
  filters: {
    clientName: "",
    channel: "",
    status: "",
    fromDate: "",
    toDate: ""
  }
};

function startOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function endOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

function addMonths(d, n) {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

function daysInMonth(d) {
  return endOfMonth(d).getDate();
}

function parseDate(s) {
  if (!s) return null;
  const [y, m, day] = s.split("-").map(Number);
  return new Date(y, m - 1, day);
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function readQuoteForm() {
  const data = new FormData(form);
  return {
    clientName: data.get("clientName").trim(),
    campaignName: data.get("campaignName").trim(),
    channel: data.get("channel"),
    startDate: data.get("startDate"),
    endDate: data.get("endDate"),
    unitPrice: Number(data.get("unitPrice")),
    quotedQuantity: Number(data.get("quotedQuantity"))
  };
}

function updatePreview() {
  const payload = readQuoteForm();
  const total = payload.unitPrice * payload.quotedQuantity;
  quotePreview.textContent = Number.isFinite(total) ? money.format(total) : money.format(0);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data;
}

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

function readFilters() {
  const data = new FormData(filterForm);
  return {
    clientName: (data.get("clientName") || "").trim(),
    channel: data.get("channel") || "",
    status: data.get("status") || "",
    fromDate: data.get("fromDate") || "",
    toDate: data.get("toDate") || ""
  };
}

function applyFilters(campaigns, filters) {
  return campaigns.filter((c) => {
    if (filters.clientName && !c.clientName.toLowerCase().includes(filters.clientName.toLowerCase())) {
      return false;
    }
    if (filters.channel && c.channel !== filters.channel) {
      return false;
    }
    if (filters.status && c.status !== filters.status) {
      return false;
    }
    if (filters.fromDate) {
      const from = parseDate(filters.fromDate);
      const end = parseDate(c.endDate);
      if (from && end && end < from) return false;
    }
    if (filters.toDate) {
      const to = parseDate(filters.toDate);
      const start = parseDate(c.startDate);
      if (to && start && start > to) return false;
    }
    return true;
  });
}

function getFilteredCampaigns() {
  return applyFilters(state.allCampaigns, state.filters);
}

async function loadCampaigns() {
  const data = await request("/api/campaigns");
  state.allCampaigns = data.campaigns || [];
  renderCurrentView();
}

function updateCounts(campaigns) {
  const counts = { quoted: 0, executing: 0, settlement_pending: 0, settled: 0 };
  campaigns.forEach((item) => {
    counts[item.status] = (counts[item.status] || 0) + 1;
  });
  document.querySelector("#quotedCount").textContent = counts.quoted;
  document.querySelector("#executingCount").textContent = counts.executing;
  document.querySelector("#pendingCount").textContent = counts.settlement_pending;
  document.querySelector("#settledCount").textContent = counts.settled;
}

function renderCurrentView() {
  const campaigns = getFilteredCampaigns();
  updateCounts(campaigns);
  if (state.currentView === "list") {
    renderCampaigns(campaigns);
  } else {
    renderTimeline(campaigns);
  }
}

function renderCampaigns(campaigns) {
  list.classList.remove("hidden");
  timelineView.classList.add("hidden");
  list.textContent = "";
  campaigns.forEach((item) => {
    list.appendChild(renderCampaign(item));
  });
}

function renderCampaign(item) {
  const node = template.content.firstElementChild.cloneNode(true);
  node.querySelector("h3").textContent = item.campaignName;
  node.querySelector(".meta").textContent = `${item.clientName} · ${item.channel} · ${item.startDate} 至 ${item.endDate}`;

  const pill = node.querySelector(".status-pill");
  pill.textContent = statusLabels[item.status] || item.status;
  if (item.status === "settlement_pending") pill.classList.add("pending");
  if (item.status === "settled") pill.classList.add("settled");

  node.querySelector(".settlement-amount").textContent = money.format(item.settlementAmount || 0);
  node.querySelector(".quote-amount").textContent = money.format(item.quoteAmount || 0);
  node.querySelector(".unit-price").textContent = money.format(item.unitPrice || 0);
  node.querySelector(".quoted-qty").textContent = number.format(item.quotedQuantity || 0);
  node.querySelector(".executed-qty").textContent = number.format(item.executedQuantity || 0);
  node.querySelector(".note").textContent = item.executionNote || "尚未登记执行说明。";

  const executionForm = node.querySelector(".execution-form");
  const qty = executionForm.elements.executedQuantity;
  const note = executionForm.elements.executionNote;
  qty.value = item.executedQuantity || "";
  note.value = item.executionNote || "";

  const disabled = item.status === "settled";
  qty.disabled = disabled;
  note.disabled = disabled;
  executionForm.querySelector("button[type='submit']").disabled = disabled;
  node.querySelector(".settle-btn").disabled = disabled || !item.executedQuantity;
  node.querySelector(".confirm-btn").disabled = item.status !== "settlement_pending";

  executionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await request(`/api/campaigns/${item.id}/execution`, {
        method: "PUT",
        body: JSON.stringify({
          executedQuantity: Number(qty.value),
          executionNote: note.value.trim()
        })
      });
      showMessage("执行数据已保存。");
      await loadCampaigns();
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  node.querySelector(".settle-btn").addEventListener("click", async () => {
    try {
      await request(`/api/campaigns/${item.id}/settlement`, { method: "POST", body: "{}" });
      showMessage("结算单已生成。");
      await loadCampaigns();
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  node.querySelector(".confirm-btn").addEventListener("click", async () => {
    try {
      await request(`/api/campaigns/${item.id}/confirm`, { method: "POST", body: "{}" });
      showMessage("结算已确认。");
      await loadCampaigns();
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  return node;
}

function groupByClient(campaigns) {
  const groups = new Map();
  campaigns.forEach((c) => {
    if (!groups.has(c.clientName)) {
      groups.set(c.clientName, []);
    }
    groups.get(c.clientName).push(c);
  });
  return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0], "zh-CN"));
}

function renderTimeline(campaigns) {
  list.classList.add("hidden");
  timelineView.classList.remove("hidden");

  const viewStart = startOfMonth(state.viewMonth);
  const viewEnd = endOfMonth(state.viewMonth);
  const totalDays = daysInMonth(viewStart);
  const dayWidth = 36;
  const trackWidth = totalDays * dayWidth;

  timelineTitle.textContent = `${viewStart.getFullYear()} 年 ${viewStart.getMonth() + 1} 月`;
  timelineGrid.textContent = "";

  const headerRow = document.createElement("div");
  headerRow.className = "tl-row-header";
  const corner = document.createElement("div");
  corner.className = "tl-corner";
  corner.textContent = "客户";
  headerRow.appendChild(corner);
  const monthsCell = document.createElement("div");
  monthsCell.className = "tl-months";
  monthsCell.style.gridTemplateColumns = `repeat(${totalDays}, ${dayWidth}px)`;
  const monthCell = document.createElement("div");
  monthCell.className = "tl-month-cell";
  monthCell.style.gridColumn = `1 / ${totalDays + 1}`;
  monthCell.textContent = `${viewStart.getFullYear()}-${String(viewStart.getMonth() + 1).padStart(2, "0")}`;
  monthsCell.appendChild(monthCell);
  headerRow.appendChild(monthsCell);
  timelineGrid.appendChild(headerRow);

  const daysRow = document.createElement("div");
  daysRow.className = "tl-days-row";
  const daysCorner = document.createElement("div");
  daysCorner.className = "tl-days-corner";
  daysCorner.textContent = "日期";
  daysRow.appendChild(daysCorner);
  const daysCells = document.createElement("div");
  daysCells.className = "tl-days";
  daysCells.style.gridTemplateColumns = `repeat(${totalDays}, ${dayWidth}px)`;
  const today = new Date();
  for (let i = 1; i <= totalDays; i++) {
    const d = new Date(viewStart.getFullYear(), viewStart.getMonth(), i);
    const cell = document.createElement("div");
    cell.className = "tl-day-cell";
    const dow = d.getDay();
    if (dow === 0 || dow === 6) cell.classList.add("weekend");
    if (isSameDay(d, today)) cell.classList.add("today");
    cell.textContent = i;
    daysCells.appendChild(cell);
  }
  daysRow.appendChild(daysCells);
  timelineGrid.appendChild(daysRow);

  const body = document.createElement("div");
  body.className = "tl-body";
  body.style.width = `${180 + trackWidth}px`;

  const clientGroups = groupByClient(campaigns);
  clientGroups.forEach(([clientName, clientCampaigns]) => {
    const row = document.createElement("div");
    row.className = "tl-client-row";

    const label = document.createElement("div");
    label.className = "tl-client-label";
    label.textContent = clientName;
    row.appendChild(label);

    const track = document.createElement("div");
    track.className = "tl-track";
    track.style.width = `${trackWidth}px`;
    track.style.minHeight = "56px";

    const bg = document.createElement("div");
    bg.className = "tl-track-bg";
    bg.style.gridTemplateColumns = `repeat(${totalDays}, ${dayWidth}px)`;
    for (let i = 1; i <= totalDays; i++) {
      const d = new Date(viewStart.getFullYear(), viewStart.getMonth(), i);
      const cell = document.createElement("div");
      const dow = d.getDay();
      if (dow === 0 || dow === 6) cell.classList.add("weekend");
      bg.appendChild(cell);
    }
    track.appendChild(bg);

    if (today >= viewStart && today <= viewEnd) {
      const todayLine = document.createElement("div");
      todayLine.className = "today-line";
      const dayOfMonth = today.getDate();
      todayLine.style.left = `${(dayOfMonth - 0.5) * dayWidth}px`;
      track.appendChild(todayLine);
    }

    clientCampaigns.forEach((c) => {
      const cStart = parseDate(c.startDate);
      const cEnd = parseDate(c.endDate);
      if (!cStart || !cEnd) return;

      const barStart = new Date(Math.max(cStart.getTime(), viewStart.getTime()));
      const barEnd = new Date(Math.min(cEnd.getTime(), viewEnd.getTime()));
      if (barStart > barEnd) return;

      const startOffset = (barStart.getDate() - 1 + (barStart.getMonth() !== viewStart.getMonth() || barStart.getFullYear() !== viewStart.getFullYear() ? 0 : 0)) * dayWidth;
      const startIdx = Math.max(0, Math.ceil((barStart - viewStart) / (1000 * 60 * 60 * 24)));
      const endIdx = Math.floor((barEnd - viewStart) / (1000 * 60 * 60 * 24));
      const left = startIdx * dayWidth;
      const width = Math.max(dayWidth * 0.6, (endIdx - startIdx + 1) * dayWidth - 4);

      const bar = document.createElement("div");
      bar.className = `tl-bar status-${c.status}`;
      bar.style.left = `${left + 2}px`;
      bar.style.width = `${width}px`;
      bar.textContent = c.campaignName;
      bar.title = `${c.campaignName}\n${c.startDate} 至 ${c.endDate}\n${statusLabels[c.status]}`;
      bar.addEventListener("click", () => showSummary(c));
      track.appendChild(bar);
    });

    row.appendChild(track);
    body.appendChild(row);
  });

  if (clientGroups.length === 0) {
    const empty = document.createElement("div");
    empty.style.padding = "40px 20px";
    empty.style.textAlign = "center";
    empty.style.color = "var(--muted)";
    empty.textContent = "当前筛选条件下没有活动数据。";
    body.appendChild(empty);
  }

  timelineGrid.appendChild(body);
}

function showSummary(c) {
  const pill = summaryCard.querySelector(".status-pill");
  pill.textContent = statusLabels[c.status] || c.status;
  pill.className = "status-pill";
  if (c.status === "settlement_pending") pill.classList.add("pending");
  if (c.status === "settled") pill.classList.add("settled");

  summaryCard.querySelector("h3").textContent = c.campaignName;
  summaryCard.querySelector(".summary-meta").textContent = `${c.clientName} · ${c.channel} · ${c.startDate} 至 ${c.endDate}`;
  summaryCard.querySelector(".quote-amount").textContent = money.format(c.quoteAmount || 0);
  summaryCard.querySelector(".unit-price").textContent = money.format(c.unitPrice || 0);
  summaryCard.querySelector(".quoted-qty").textContent = number.format(c.quotedQuantity || 0);
  summaryCard.querySelector(".executed-qty").textContent = number.format(c.executedQuantity || 0);
  summaryCard.querySelector(".settlement-amount").textContent = money.format(c.settlementAmount || 0);
  summaryCard.querySelector(".summary-note").textContent = c.executionNote || "尚未登记执行说明。";

  summaryOverlay.classList.remove("hidden");
}

function closeSummary() {
  summaryOverlay.classList.add("hidden");
}

function switchView(view) {
  state.currentView = view;
  viewBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === view);
  });
  renderCurrentView();
}

form.addEventListener("input", updatePreview);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await request("/api/campaigns", {
      method: "POST",
      body: JSON.stringify(readQuoteForm())
    });
    showMessage("报价已创建。");
    await loadCampaigns();
  } catch (error) {
    showMessage(error.message, true);
  }
});

refreshBtn.addEventListener("click", async () => {
  try {
    await loadCampaigns();
    showMessage("数据已刷新。");
  } catch (error) {
    showMessage(error.message, true);
  }
});

filterForm.addEventListener("input", () => {
  state.filters = readFilters();
  renderCurrentView();
});

filterForm.addEventListener("reset", () => {
  setTimeout(() => {
    state.filters = readFilters();
    renderCurrentView();
  }, 0);
});

viewBtns.forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

prevMonthBtn.addEventListener("click", () => {
  state.viewMonth = addMonths(state.viewMonth, -1);
  renderCurrentView();
});

nextMonthBtn.addEventListener("click", () => {
  state.viewMonth = addMonths(state.viewMonth, 1);
  renderCurrentView();
});

todayBtn.addEventListener("click", () => {
  state.viewMonth = startOfMonth(new Date());
  renderCurrentView();
});

summaryCard.querySelector(".summary-close").addEventListener("click", closeSummary);
summaryOverlay.addEventListener("click", (e) => {
  if (e.target === summaryOverlay) closeSummary();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSummary();
});

updatePreview();
loadCampaigns().catch((error) => showMessage(error.message, true));
