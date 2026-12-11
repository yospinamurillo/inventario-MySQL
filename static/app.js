(() => {
  "use strict";

  let currentUser = null;
  let products = [];
  let users = [];
  let movements = [];
  let editingId = null;

  // --- Elementos ---
  const authPanel = document.getElementById("auth-panel");
  const appPanel = document.getElementById("app-panel");
  const userBar = document.getElementById("user-bar");
  const userGreeting = document.getElementById("user-greeting");
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const authMessage = document.getElementById("auth-message");

  const form = document.getElementById("product-form");
  const formTitle = document.getElementById("form-title");
  const productIdInput = document.getElementById("product-id");
  const btnSubmitProduct = document.getElementById("btn-submit-product");
  const btnCancelEdit = document.getElementById("btn-cancel-edit");
  const formMessage = document.getElementById("form-message");
  const listMessage = document.getElementById("list-message");
  const tbody = document.getElementById("products-body");
  const emptyState = document.getElementById("empty-state");
  const totalBadge = document.getElementById("total-badge");
  const refreshBtn = document.getElementById("btn-refresh");

  const adminPanel = document.getElementById("admin-panel");
  const usersBody = document.getElementById("users-body");
  const usersMessage = document.getElementById("users-message");
  const refreshUsersBtn = document.getElementById("btn-refresh-users");

  const movementsBody = document.getElementById("movements-body");
  const movementsMessage = document.getElementById("movements-message");
  const movementsEmpty = document.getElementById("movements-empty");
  const refreshMovementsBtn = document.getElementById("btn-refresh-movements");

  function showMessage(el, text, type) {
    el.textContent = text || "";
    el.className = "message" + (type ? " " + type : "");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatPrice(value) {
    const n = Number(value);
    if (Number.isNaN(n)) return value;
    return n.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  async function api(url, options) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || "Error en la solicitud");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // --- Vista auth/app ---
  function isAdmin() {
    return currentUser && currentUser.role === "admin";
  }

  function showAuth() {
    authPanel.classList.remove("hidden");
    appPanel.classList.add("hidden");
    userBar.classList.add("hidden");
    totalBadge.classList.add("hidden");
    adminPanel.classList.add("hidden");
    products = [];
    users = [];
    movements = [];
    resetProductForm();
    renderProducts();
    renderMovements();
  }

  function showApp() {
    authPanel.classList.add("hidden");
    appPanel.classList.remove("hidden");
    userBar.classList.remove("hidden");
    totalBadge.classList.remove("hidden");
    userGreeting.textContent = "Hola, " + currentUser.username + " (" + (currentUser.role || "admin") + ")";
    showMessage(authMessage, "");
    adminPanel.classList.toggle("hidden", !isAdmin());
  }

  function setActiveTab(tabName) {
    document.querySelectorAll(".tab[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    loginForm.classList.toggle("hidden", tabName !== "login");
    registerForm.classList.toggle("hidden", tabName !== "register");
    showMessage(authMessage, "");
  }

  function resetProductForm() {
    editingId = null;
    productIdInput.value = "";
    form.reset();
    form.elements["quantity"].value = "0";
    form.elements["price"].value = "0.00";
    formTitle.textContent = "Agregar producto";
    btnSubmitProduct.textContent = "Guardar producto";
    btnCancelEdit.classList.add("hidden");
  }

  function startEditProduct(product) {
    editingId = product.id;
    productIdInput.value = String(product.id);
    form.elements["name"].value = product.name || "";
    form.elements["sku"].value = product.sku || "";
    form.elements["quantity"].value = String(product.quantity ?? 0);
    form.elements["price"].value = String(product.price ?? 0);
    formTitle.textContent = "Editar producto";
    btnSubmitProduct.textContent = "Actualizar producto";
    btnCancelEdit.classList.remove("hidden");
    showMessage(formMessage, "Editando producto #" + product.id + ".", "");
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  document.querySelectorAll(".tab[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  // --- Productos ---
  function renderProducts() {
    totalBadge.textContent = products.length + (products.length === 1 ? " producto" : " productos");

    if (products.length === 0) {
      tbody.innerHTML = "";
      emptyState.style.display = "block";
      return;
    }

    emptyState.style.display = "none";
    tbody.innerHTML = products
      .map((p) => {
        const sku = p.sku ? escapeHtml(p.sku) : '<span class="muted">—</span>';
        const deleteBtn = isAdmin()
          ? '<button class="btn-danger" data-action="delete" data-id="' + p.id + '">Eliminar</button>'
          : "";
        return (
          "<tr>" +
            "<td>" + escapeHtml(p.name) + "</td>" +
            "<td>" + sku + "</td>" +
            '<td class="num">' + escapeHtml(p.quantity) + "</td>" +
            '<td class="num">$' + formatPrice(p.price) + "</td>" +
            '<td><div class="actions">' +
              '<button class="btn btn-ghost btn-small" data-action="edit" data-id="' + p.id + '">Editar</button>' +
              deleteBtn +
            "</div></td>" +
          "</tr>"
        );
      })
      .join("");
  }

  async function loadProducts() {
    showMessage(listMessage, "");
    try {
      const data = await api("/api/products");
      products = data.products || [];
      renderProducts();
    } catch (err) {
      if (err.status === 401) {
        currentUser = null;
        showAuth();
        showMessage(authMessage, "Tu sesión expiró. Inicia sesión de nuevo.", "error");
        return;
      }
      showMessage(listMessage, "No se pudieron cargar los productos: " + err.message, "error");
    }
  }

  // --- Usuarios (admin) ---
  function renderUsers() {
    if (!isAdmin()) {
      usersBody.innerHTML = "";
      return;
    }
    usersBody.innerHTML = users
      .map((u) => {
        const isSelf = String(u.id) === String(currentUser.id);
        const roleBadge = '<span class="role-pill role-' + escapeHtml(u.role) + '">' + escapeHtml(u.role) + "</span>";
        const action = isSelf
          ? '<span class="muted">Tu cuenta</span>'
          : '<select class="role-select" data-action="role" data-id="' + u.id + '">' +
              '<option value="admin"' + (u.role === "admin" ? " selected" : "") + ">admin</option>" +
              '<option value="vendedor"' + (u.role === "vendedor" ? " selected" : "") + ">vendedor</option>" +
            "</select>";
        return (
          "<tr>" +
            "<td>" + escapeHtml(u.username) + (isSelf ? ' <span class="muted">(tú)</span>' : "") + "</td>" +
            "<td>" + roleBadge + "</td>" +
            "<td>" + escapeHtml(u.created_at || "") + "</td>" +
            "<td>" + action + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  async function loadUsers() {
    if (!isAdmin()) return;
    showMessage(usersMessage, "");
    try {
      const data = await api("/api/users");
      users = data.users || [];
      renderUsers();
    } catch (err) {
      if (err.status === 403) {
        adminPanel.classList.add("hidden");
        return;
      }
      showMessage(usersMessage, "No se pudieron cargar usuarios: " + err.message, "error");
    }
  }

  usersBody.addEventListener("change", async (e) => {
    const sel = e.target.closest("[data-action='role']");
    if (!sel) return;
    const id = sel.dataset.id;
    const role = sel.value;
    showMessage(usersMessage, "");
    try {
      await api("/api/users/" + id + "/role", {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      const u = users.find((x) => String(x.id) === String(id));
      if (u) u.role = role;
      renderUsers();
      showMessage(usersMessage, "Rol actualizado.", "success");
      setTimeout(() => {
        if (usersMessage.textContent === "Rol actualizado.") showMessage(usersMessage, "");
      }, 2000);
    } catch (err) {
      showMessage(usersMessage, err.message, "error");
      await loadUsers(); // revertir select
    }
  });

  refreshUsersBtn.addEventListener("click", loadUsers);

  // --- Movimientos / Auditoría ---
  function actionLabel(action) {
    const map = { created: "Creación", updated: "Edición", deleted: "Eliminación" };
    return map[action] || action;
  }

  function renderMovements() {
    if (!movements || movements.length === 0) {
      movementsBody.innerHTML = "";
      movementsEmpty.style.display = "block";
      return;
    }
    movementsEmpty.style.display = "none";
    movementsBody.innerHTML = movements
      .map((m) => {
        return (
          "<tr>" +
            "<td>" + escapeHtml(m.created_at || "") + "</td>" +
            "<td>" + escapeHtml(m.username || "") + "</td>" +
            "<td>" + escapeHtml(actionLabel(m.action)) + "</td>" +
            "<td>" + escapeHtml(m.product_name || "") + "</td>" +
            '<td class="detail-cell">' + escapeHtml(m.detail || "") + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  async function loadMovements() {
    showMessage(movementsMessage, "");
    try {
      const data = await api("/api/movements?limit=100");
      movements = data.movements || [];
      renderMovements();
    } catch (err) {
      if (err.status === 401) return;
      showMessage(movementsMessage, "No se pudieron cargar movimientos: " + err.message, "error");
    }
  }

  refreshMovementsBtn.addEventListener("click", loadMovements);

  // --- Sesión ---
  async function loadAppData() {
    await loadProducts();
    await loadUsers();
    await loadMovements();
  }

  async function checkSession() {
    try {
      const data = await api("/api/me");
      if (data.authenticated) {
        currentUser = data.user;
        showApp();
        await loadAppData();
      } else {
        showAuth();
      }
    } catch (_err) {
      showAuth();
      showMessage(authMessage, "No se pudo conectar con el servidor.", "error");
    }
  }

  // --- Registro ---
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showMessage(authMessage, "");

    const fd = new FormData(registerForm);
    const username = String(fd.get("username") || "").trim();
    const password = String(fd.get("password") || "");
    const confirm = String(fd.get("confirm") || "");

    if (password !== confirm) {
      showMessage(authMessage, "Las contraseñas no coinciden.", "error");
      return;
    }

    try {
      const data = await api("/api/register", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      currentUser = data.user;
      registerForm.reset();
      showApp();
      await loadAppData();
    } catch (err) {
      showMessage(authMessage, err.message, "error");
    }
  });

  // --- Login ---
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showMessage(authMessage, "");

    const fd = new FormData(loginForm);
    const username = String(fd.get("username") || "").trim();
    const password = String(fd.get("password") || "");

    try {
      const data = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      currentUser = data.user;
      loginForm.reset();
      showApp();
      await loadAppData();
    } catch (err) {
      showMessage(authMessage, err.message, "error");
    }
  });

  // --- Logout ---
  document.getElementById("btn-logout").addEventListener("click", async () => {
    try {
      await api("/api/logout", { method: "POST" });
    } catch (_err) {
      // limpiamos vista igual
    }
    currentUser = null;
    products = [];
    showAuth();
    setActiveTab("login");
  });

  // --- Crear / Editar producto ---
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showMessage(formMessage, "");

    const fd = new FormData(form);
    const payload = {
      name: String(fd.get("name") || "").trim(),
      sku: String(fd.get("sku") || "").trim(),
      quantity: fd.get("quantity"),
      price: fd.get("price"),
    };

    if (!payload.name) {
      showMessage(formMessage, "El nombre es obligatorio.", "error");
      return;
    }

    const isEdit = Boolean(editingId);
    const url = isEdit ? "/api/products/" + editingId : "/api/products";
    const method = isEdit ? "PUT" : "POST";

    try {
      const data = await api(url, {
        method,
        body: JSON.stringify(payload),
      });

      if (isEdit) {
        const idx = products.findIndex((p) => String(p.id) === String(editingId));
        if (idx !== -1) products[idx] = data.product;
        showMessage(formMessage, "Producto actualizado.", "success");
      } else {
        products.unshift(data.product);
        showMessage(formMessage, "Producto guardado.", "success");
      }

      resetProductForm();
      renderProducts();
      await loadMovements();

      setTimeout(() => {
        if (
          formMessage.textContent === "Producto guardado." ||
          formMessage.textContent === "Producto actualizado."
        ) {
          showMessage(formMessage, "");
        }
      }, 2000);
    } catch (err) {
      if (err.status === 401) {
        currentUser = null;
        showAuth();
        return;
      }
      showMessage(formMessage, err.message, "error");
    }
  });

  btnCancelEdit.addEventListener("click", () => {
    resetProductForm();
    showMessage(formMessage, "");
  });

  // --- Editar / Eliminar producto ---
  tbody.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;

    if (action === "edit") {
      const product = products.find((p) => String(p.id) === String(id));
      if (product) startEditProduct(product);
      return;
    }

    if (action === "delete") {
      if (!confirm("¿Eliminar este producto?")) return;

      try {
        await api("/api/products/" + id, { method: "DELETE" });
        products = products.filter((p) => String(p.id) !== String(id));
        if (String(editingId) === String(id)) resetProductForm();
        renderProducts();
        await loadMovements();
      } catch (err) {
        if (err.status === 401) {
          currentUser = null;
          showAuth();
          return;
        }
        if (err.status === 403) {
          showMessage(listMessage, err.message, "error");
          await checkSession();
          return;
        }
        showMessage(listMessage, err.message, "error");
      }
    }
  });

  refreshBtn.addEventListener("click", loadProducts);

  // --- Inicio ---
  checkSession();
})();
