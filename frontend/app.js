const api = {
  dashboard: "/api/dashboard",
  batches: "/api/batches",
  checks: "/api/checks",
  sales: "/api/sales",
  reset: "/api/reset-demo"
};

const state = {
  batches: [],
  checks: [],
  sales: [],
  selectedBatchId: "",
  filter: ""
};

const statusText = {
  quarantine: "检疫中",
  released: "可售",
  treatment: "治疗中",
  dead: "全损"
};

const typeText = {
  tropical_fish: "热带鱼",
  marine_fish: "海水鱼",
  shrimp: "虾",
  snail: "螺",
  plant: "水草",
  coral: "珊瑚"
};

const $ = (selector) => document.querySelector(selector);

function today() {
  return new Date().toISOString().slice(0, 10);
}

function money(value) {
  return `￥${Number(value || 0).toFixed(2)}`;
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || "请求失败");
    error.details = data.details;
    throw error;
  }
  return data;
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2400);
}

function showConfirm(title, message) {
  return new Promise((resolve) => {
    const modal = $("#confirmModal");
    const modalTitle = $("#confirmModalTitle");
    const modalMessage = $("#confirmModalMessage");
    const inputWrapper = $("#confirmModalInputWrapper");
    const okBtn = $("#confirmModalOk");
    const cancelBtn = $("#confirmModalCancel");

    modalTitle.textContent = title;
    modalMessage.textContent = message;
    inputWrapper.hidden = true;
    modal.hidden = false;

    const cleanup = () => {
      modal.hidden = true;
      okBtn.onclick = null;
      cancelBtn.onclick = null;
    };

    okBtn.onclick = () => {
      cleanup();
      resolve(true);
    };

    cancelBtn.onclick = () => {
      cleanup();
      resolve(false);
    };
  });
}

function showPrompt(title, message, label, defaultValue = "") {
  return new Promise((resolve) => {
    const modal = $("#confirmModal");
    const modalTitle = $("#confirmModalTitle");
    const modalMessage = $("#confirmModalMessage");
    const inputWrapper = $("#confirmModalInputWrapper");
    const inputLabel = $("#confirmModalInputLabel");
    const input = $("#confirmModalInput");
    const okBtn = $("#confirmModalOk");
    const cancelBtn = $("#confirmModalCancel");

    modalTitle.textContent = title;
    modalMessage.textContent = message;
    inputLabel.textContent = label;
    input.value = defaultValue;
    inputWrapper.hidden = false;
    modal.hidden = false;
    input.focus();

    const cleanup = () => {
      modal.hidden = true;
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      input.onkeydown = null;
    };

    const handleOk = () => {
      const value = input.value.trim();
      cleanup();
      resolve(value);
    };

    okBtn.onclick = handleOk;

    cancelBtn.onclick = () => {
      cleanup();
      resolve(null);
    };

    input.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleOk();
      }
    };
  });
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function fillDashboard(data) {
  $("#totalStock").textContent = data.totalStock;
  $("#releasedStock").textContent = data.releasedStock;
  $("#quarantineStock").textContent = data.quarantineStock;
  $("#totalSales").textContent = money(data.totalSales);
  $("#deadCount").textContent = data.deadCount;
}

function renderBatches() {
  const tbody = $("#batchTable");
  const batches = state.filter ? state.batches.filter((batch) => batch.status === state.filter) : state.batches;
  if (!batches.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty">暂无批次</td></tr>`;
    return;
  }

  tbody.innerHTML = batches
    .map(
      (batch) => `
        <tr>
          <td><span class="code">${batch.id}</span><br><span class="meta">${typeText[batch.type] || batch.type}</span></td>
          <td>
            <strong>${escapeHtml(batch.name)}</strong>
            ${batch.isEarlyReleased ? `<br><span class="badge early-release" style="background:#fff3cd;color:#856404;">提前放行</span>` : ""}
            ${batch.isEarlyReleased && batch.earlyReleaseNote ? `<br><span class="meta" style="color:#856404;">原因：${escapeHtml(batch.earlyReleaseNote)}</span>` : ""}
            <br><span class="meta">${escapeHtml(batch.supplier || "未填供应商")}</span>
          </td>
          <td>${escapeHtml(batch.tankNo || "-")}</td>
          <td><span class="badge ${batch.status}">${statusText[batch.status]}</span></td>
          <td>${batch.available} / ${batch.quantityIn}<br><span class="meta">死 ${batch.deadCount}，售 ${batch.soldCount}</span></td>
          <td>
            ${batch.quarantineEndDate}
            ${batch.status === "quarantine" && batch.remainingQuarantineDays > 0 ? `<br><span class="meta">剩余${batch.remainingQuarantineDays}天</span>` : ""}
            ${batch.isEarlyReleased && batch.remainingQuarantineDays > 0 ? `<br><span class="meta" style="color:#856404;">提前${batch.remainingQuarantineDays}天放行</span>` : ""}
          </td>
          <td>${money(batch.salePrice)}</td>
          <td>
            <div class="row-actions">
              <button class="small-button" data-action="select" data-id="${batch.id}">检疫</button>
              ${
                batch.status !== "released"
                  ? `<button class="small-button" data-action="release" data-id="${batch.id}">放行</button>`
                  : ""
              }
              ${
                batch.status !== "treatment"
                  ? `<button class="small-button" data-action="treat" data-id="${batch.id}">治疗</button>`
                  : ""
              }
            </div>
          </td>
        </tr>
      `
    )
    .join("");
}

function renderSaleOptions() {
  const select = $("#saleForm select[name='batchId']");
  const released = state.batches.filter((batch) => batch.canSell);
  if (!released.length) {
    select.innerHTML = `<option value="">暂无可售批次</option>`;
    $("#saleForm input[name='unitPrice']").value = "";
    return;
  }
  select.innerHTML = released
    .map((batch) => `<option value="${batch.id}">${escapeHtml(batch.name)} - ${batch.available} 只/株/件</option>`)
    .join("");
  syncSalePrice();
}

function renderChecks() {
  const selected = state.batches.find((batch) => batch.id === state.selectedBatchId);
  $("#selectedBatchText").textContent = selected ? `${selected.name} ${selected.id}` : "未选择批次";
  $("#checkForm input[name='batchId']").value = state.selectedBatchId;
  const list = $("#checkList");
  const checks = state.selectedBatchId
    ? state.checks.filter((check) => check.batchId === state.selectedBatchId)
    : state.checks.slice(0, 5);

  if (!checks.length) {
    list.innerHTML = `<div class="empty">暂无检疫记录</div>`;
    return;
  }

  list.innerHTML = checks
    .map(
      (check) => `
        <article class="timeline-item">
          <strong>
            ${check.checkDate}
            <span class="badge ${check.status}">${statusText[check.status]}</span>
            ${check.earlyRelease ? `<span class="badge early-release" style="background:#fff3cd;color:#856404;">提前${check.earlyReleaseDays}天放行</span>` : ""}
          </strong>
          <div class="meta">水温 ${check.temperature || "-"} ℃，pH ${check.ph || "-"}，氨氮 ${check.ammonia ?? "-"}，新增死亡 ${check.deaths}</div>
          <div>${escapeHtml(check.action || "未记录处理")}</div>
          <div class="meta">${escapeHtml(check.note || "")}</div>
        </article>
      `
    )
    .join("");
}

function renderSales() {
  const list = $("#saleList");
  if (!state.sales.length) {
    list.innerHTML = `<div class="empty">暂无销售记录</div>`;
    return;
  }
  list.innerHTML = state.sales
    .slice(0, 6)
    .map(
      (sale) => `
        <article class="sale-item">
          <strong>${escapeHtml(sale.customerName)} · ${money(sale.total)}</strong>
          <div>${sale.items
            .map((item) => `${escapeHtml(item.batchName)} × ${item.quantity}，${money(item.subtotal)}`)
            .join("<br>")}</div>
          <div class="meta">${new Date(sale.soldAt).toLocaleString()} ${escapeHtml(sale.note || "")}</div>
        </article>
      `
    )
    .join("");
}

function renderAll() {
  renderBatches();
  renderSaleOptions();
  renderChecks();
  renderSales();
}

async function loadAll() {
  const [dashboard, batches, checks, sales] = await Promise.all([
    request(api.dashboard),
    request(api.batches),
    request(api.checks),
    request(api.sales)
  ]);
  state.batches = batches;
  state.checks = checks;
  state.sales = sales;
  if (!state.selectedBatchId && batches.length) state.selectedBatchId = batches[0].id;
  fillDashboard(dashboard);
  renderAll();
}

function syncSalePrice() {
  const form = $("#saleForm");
  const batch = state.batches.find((item) => item.id === form.batchId.value);
  if (batch) {
    form.unitPrice.value = Number(batch.salePrice || 0).toFixed(2);
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function updateBatchStatus(id, status, forceRelease = false, earlyReleaseNote = "") {
  await request(`/api/batches/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, forceRelease, earlyReleaseNote })
  });
  showToast("批次状态已更新");
  await loadAll();
}

function bindEvents() {
  $("#batchForm").arrivalDate.value = today();
  $("#checkForm").checkDate.value = today();

  $("#refreshBtn").addEventListener("click", () => loadAll().then(() => showToast("数据已刷新")));

  $("#resetBtn").addEventListener("click", async () => {
    await request(api.reset, { method: "POST", body: "{}" });
    state.selectedBatchId = "";
    await loadAll();
    showToast("演示数据已重置");
  });

  $("#batchForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = formData(event.currentTarget);
    await request(api.batches, { method: "POST", body: JSON.stringify(data) });
    event.currentTarget.reset();
    event.currentTarget.arrivalDate.value = today();
    event.currentTarget.quarantineDays.value = 7;
    event.currentTarget.deadCount.value = 0;
    await loadAll();
    showToast("入库批次已保存");
  });

  $("#checkForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = formData(event.currentTarget);
    if (!data.batchId) {
      showToast("请先选择一个批次");
      return;
    }
    try {
      await request(api.checks, { method: "POST", body: JSON.stringify(data) });
      event.currentTarget.deaths.value = 0;
      event.currentTarget.action.value = "";
      event.currentTarget.note.value = "";
      await loadAll();
      showToast("检疫记录已保存");
    } catch (error) {
      if (error.details && error.details.requiresConfirmation) {
        const remainingDays = error.details.remainingDays;
        const endDate = error.details.quarantineEndDate;
        const confirmed = await showConfirm(
          "检疫期未满",
          `该批次还需隔离 ${remainingDays} 天，预计 ${endDate} 到期。\n\n是否确认提前放行？此操作将在检疫记录中永久标记。`
        );
        if (confirmed) {
          const note = await showPrompt(
            "提前放行原因",
            "请填写提前放行的原因，该原因将被记录在检疫历史中：",
            "放行原因：",
            ""
          );
          if (note !== null) {
            try {
              await request(api.checks, {
                method: "POST",
                body: JSON.stringify({ ...data, forceRelease: true, earlyReleaseNote: note })
              });
              event.currentTarget.deaths.value = 0;
              event.currentTarget.action.value = "";
              event.currentTarget.note.value = "";
              await loadAll();
              showToast("检疫记录已保存，已提前放行");
            } catch (e) {
              showToast(e.message);
            }
          }
        }
      } else {
        showToast(error.message);
      }
    }
  });

  $("#saleForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = formData(event.currentTarget);
    if (!data.batchId) {
      showToast("暂无可售批次");
      return;
    }
    await request(api.sales, {
      method: "POST",
      body: JSON.stringify({
        customerName: data.customerName,
        note: data.note,
        items: [{ batchId: data.batchId, quantity: data.quantity, unitPrice: data.unitPrice }]
      })
    });
    event.currentTarget.quantity.value = 1;
    event.currentTarget.note.value = "";
    await loadAll();
    showToast("销售单已保存，库存已扣减");
  });

  $("#saleForm select[name='batchId']").addEventListener("change", syncSalePrice);

  $("#batchTable").addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const id = button.dataset.id;
    if (button.dataset.action === "select") {
      state.selectedBatchId = id;
      renderChecks();
      showToast("已选择检疫批次");
    }
    if (button.dataset.action === "release") {
      try {
        await updateBatchStatus(id, "released");
      } catch (error) {
        if (error.details && error.details.requiresConfirmation) {
          const remainingDays = error.details.remainingDays;
          const endDate = error.details.quarantineEndDate;
          const confirmed = await showConfirm(
            "检疫期未满",
            `该批次还需隔离 ${remainingDays} 天，预计 ${endDate} 到期。\n\n是否确认提前放行？此操作将在检疫记录中永久标记。`
          );
          if (confirmed) {
            const note = await showPrompt(
              "提前放行原因",
              "请填写提前放行的原因，该原因将被记录在检疫历史中：",
              "放行原因：",
              ""
            );
            if (note !== null) {
              try {
                await updateBatchStatus(id, "released", true, note);
              } catch (e) {
                showToast(e.message);
              }
            }
          }
        } else {
          showToast(error.message);
        }
      }
    }
    if (button.dataset.action === "treat") await updateBatchStatus(id, "treatment");
  });

  document.querySelectorAll(".segmented button").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".segmented button").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      state.filter = button.dataset.filter;
      renderBatches();
    });
  });
}

bindEvents();
loadAll().catch((error) => showToast(error.message));
