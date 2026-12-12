/* ============================================================
   Flona Fashion - application script
   ------------------------------------------------------------
   Plain vanilla JavaScript, no build step. Organised in small
   sections:
     1.  Constants and helpers
     2.  Storage helpers
     3.  DOM references
     4.  Cart
     5.  Wishlist
     6.  Product rendering, search, filter and sort
     7.  Quick view and shared modal
     8.  Checkout and payment validation
     9.  Orders
    10.  Reviews
    11.  Theme, navigation and page effects
    12.  Newsletter, footer and initialisation
   ============================================================ */

(function () {
  "use strict";

  /* ---------- 1. Constants and helpers ---------- */

  var PROMO_CODES = { FLONA10: 0.10 };
  var FREE_SHIPPING_THRESHOLD = 2000;
  var SHIPPING_FEE = 60;
  var MAX_QTY = 99;
  var MAX_ORDERS = 20;
  var DEFAULT_MAX_PRICE = 2000;

  var STORAGE_KEYS = {
    cart: "flona.cart.v1",
    wishlist: "flona.wishlist.v1",
    orders: "flona.orders.v1",
    reviews: "flona.reviews.v1",
    promo: "flona.promo.v1",
    theme: "flona.theme.v1",
    newsletter: "flona.newsletter.v1"
  };

  var HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M12 20.3 4.9 13.4a4.8 4.8 0 0 1 0-6.9 4.9 4.9 0 0 1 7 0l.1.1.1-.1a4.9 4.9 0 0 1 7 0 4.8 4.8 0 0 1 0 6.9Z" ' +
    'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"></path></svg>';

  var prefersReducedMotion = !!(window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function formatEGP(value) {
    return Math.round(value).toLocaleString("en-US") + " EGP";
  }

  function formatDate(isoString) {
    var date = new Date(isoString);
    if (isNaN(date.getTime())) {
      return "";
    }
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  function pad2(value) {
    return value < 10 ? "0" + value : String(value);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      if (character === "&") { return "&amp;"; }
      if (character === "<") { return "&lt;"; }
      if (character === ">") { return "&gt;"; }
      if (character === '"') { return "&quot;"; }
      return "&#39;";
    });
  }

  function starsMarkup(rating) {
    var rounded = Math.round(rating);
    var html = '<span class="stars" role="img" aria-label="Rated ' + rating + ' out of 5">';
    for (var i = 1; i <= 5; i++) {
      html += '<span class="star' + (i <= rounded ? " filled" : "") + '" aria-hidden="true">&#9733;</span>';
    }
    return html + "</span>";
  }

  function discountPercent(product) {
    if (!product.oldPrice || product.oldPrice <= product.price) {
      return 0;
    }
    return Math.round((product.oldPrice - product.price) / product.oldPrice * 100);
  }

  function findProduct(id) {
    for (var i = 0; i < PRODUCTS.length; i++) {
      if (PRODUCTS[i].id === id) {
        return PRODUCTS[i];
      }
    }
    return null;
  }

  /* ---------- 2. Storage helpers ---------- */

  function readStorage(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null) {
        return fallback;
      }
      return JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function loadCart() {
    var raw = readStorage(STORAGE_KEYS.cart, []);
    var lines = [];
    if (!Array.isArray(raw)) {
      return lines;
    }
    for (var i = 0; i < raw.length; i++) {
      var entry = raw[i];
      if (!entry || typeof entry.id !== "number") {
        continue;
      }
      var product = findProduct(entry.id);
      if (!product || product.stock <= 0) {
        continue;
      }
      var qty = parseInt(entry.qty, 10);
      if (isNaN(qty) || qty < 1) {
        qty = 1;
      }
      qty = Math.min(qty, Math.min(product.stock, MAX_QTY));
      var existing = findCartLineIn(lines, entry.id);
      if (existing) {
        existing.qty = Math.min(existing.qty + qty, Math.min(product.stock, MAX_QTY));
      } else {
        lines.push({ id: entry.id, qty: qty });
      }
    }
    return lines;
  }

  function loadWishlist() {
    var raw = readStorage(STORAGE_KEYS.wishlist, []);
    var ids = [];
    if (!Array.isArray(raw)) {
      return ids;
    }
    for (var i = 0; i < raw.length; i++) {
      if (typeof raw[i] === "number" && findProduct(raw[i]) && ids.indexOf(raw[i]) === -1) {
        ids.push(raw[i]);
      }
    }
    return ids;
  }

  function loadOrders() {
    var raw = readStorage(STORAGE_KEYS.orders, []);
    if (!Array.isArray(raw)) {
      return [];
    }
    var valid = [];
    for (var i = 0; i < raw.length; i++) {
      if (raw[i] && typeof raw[i].id === "string" && Array.isArray(raw[i].items) &&
        raw[i].customer && typeof raw[i].customer === "object") {
        valid.push(raw[i]);
      }
    }
    return valid;
  }

  function loadReviews() {
    var seed = [{
      id: "seed-1",
      name: "Mariam",
      text: "Lovely bag, the color is exactly like the photo.",
      rating: 5,
      date: "2026-01-18T10:00:00.000Z"
    }];
    var raw = readStorage(STORAGE_KEYS.reviews, null);
    if (raw === null) {
      writeStorage(STORAGE_KEYS.reviews, seed);
      return seed;
    }
    if (!Array.isArray(raw)) {
      return seed;
    }
    var reviews = [];
    for (var i = 0; i < raw.length; i++) {
      var item = raw[i];
      if (!item || typeof item.name !== "string" || typeof item.text !== "string") {
        continue;
      }
      var rating = parseInt(item.rating, 10);
      if (isNaN(rating) || rating < 1 || rating > 5) {
        rating = 5;
      }
      reviews.push({
        id: typeof item.id === "string" ? item.id : "r-" + i,
        name: item.name,
        text: item.text,
        rating: rating,
        date: typeof item.date === "string" ? item.date : new Date().toISOString()
      });
    }
    return reviews;
  }

  /* ---------- 3. DOM references ---------- */

  var siteHeader = document.getElementById("siteHeader");
  var primaryNav = document.getElementById("primaryNav");
  var menuBtn = document.getElementById("menuBtn");
  var themeBtn = document.getElementById("themeBtn");
  var wishlistBtn = document.getElementById("wishlistBtn");
  var wishlistCount = document.getElementById("wishlistCount");
  var cartLink = document.getElementById("cartLink");
  var countEl = document.getElementById("count");

  var searchInput = document.getElementById("searchInput");
  var categoryFilter = document.getElementById("categoryFilter");
  var sortSelect = document.getElementById("sortSelect");
  var maxPrice = document.getElementById("maxPrice");
  var maxPriceValue = document.getElementById("maxPriceValue");
  var resetFiltersBtn = document.getElementById("resetFilters");
  var emptyResetBtn = document.getElementById("emptyResetBtn");
  var resultsLine = document.getElementById("resultsLine");
  var productGrid = document.getElementById("productGrid");
  var noProducts = document.getElementById("noProducts");

  var cartList = document.getElementById("cartList");
  var emptyMsg = document.getElementById("emptyMsg");
  var cartSummary = document.getElementById("cartSummary");
  var promoForm = document.getElementById("promoForm");
  var promoInput = document.getElementById("promoInput");
  var removePromoBtn = document.getElementById("removePromoBtn");
  var promoMsg = document.getElementById("promoMsg");
  var shippingText = document.getElementById("shippingText");
  var shippingBar = document.getElementById("shippingBar");
  var subtotalValue = document.getElementById("subtotalValue");
  var discountRow = document.getElementById("discountRow");
  var discountLabel = document.getElementById("discountLabel");
  var discountValue = document.getElementById("discountValue");
  var shippingValue = document.getElementById("shippingValue");
  var totalEl = document.getElementById("total");
  var clearBtn = document.getElementById("clearBtn");

  var checkoutForm = document.getElementById("checkoutForm");
  var nameInput = document.getElementById("name");
  var emailInput = document.getElementById("email");
  var phoneInput = document.getElementById("phone");
  var paymentSelect = document.getElementById("payment");
  var cardFields = document.getElementById("cardFields");
  var cardNumber = document.getElementById("cardNumber");
  var cardExpiry = document.getElementById("cardExpiry");
  var cardCvv = document.getElementById("cardCvv");
  var walletFields = document.getElementById("walletFields");
  var walletNumber = document.getElementById("walletNumber");
  var formError = document.getElementById("error");

  var nameError = document.getElementById("nameError");
  var emailError = document.getElementById("emailError");
  var phoneError = document.getElementById("phoneError");
  var cardNumberError = document.getElementById("cardNumberError");
  var cardExpiryError = document.getElementById("cardExpiryError");
  var cardCvvError = document.getElementById("cardCvvError");
  var walletError = document.getElementById("walletError");

  var ordersList = document.getElementById("ordersList");
  var noOrders = document.getElementById("noOrders");

  var reviewForm = document.getElementById("reviewForm");
  var reviewSummary = document.getElementById("reviewSummary");
  var reviewList = document.getElementById("reviewList");
  var revName = document.getElementById("revName");
  var revText = document.getElementById("revText");
  var revNameError = document.getElementById("revNameError");
  var revTextError = document.getElementById("revTextError");
  var ratingOptions = document.getElementById("ratingOptions");

  var backToTop = document.getElementById("backToTop");
  var toast = document.getElementById("toast");

  var modal = document.getElementById("modal");
  var modalBody = document.getElementById("modalBody");
  var modalPanel = modal.querySelector(".modal-panel");

  var newsletterForm = document.getElementById("newsletterForm");
  var newsletterEmail = document.getElementById("newsletterEmail");
  var newsletterMsg = document.getElementById("newsletterMsg");
  var yearEl = document.getElementById("year");

  /* ---------- Application state ---------- */

  var cart = loadCart();
  var wishlist = loadWishlist();
  var orders = loadOrders();
  var reviews = loadReviews();
  var activePromo = readStorage(STORAGE_KEYS.promo, "");
  var subscribers = readStorage(STORAGE_KEYS.newsletter, []);
  if (!Array.isArray(subscribers)) {
    subscribers = [];
  }
  if (typeof activePromo !== "string" || !PROMO_CODES[activePromo]) {
    activePromo = "";
  }

  var filters = {
    search: "",
    category: "all",
    sort: "default",
    maxPrice: DEFAULT_MAX_PRICE
  };

  var toastTimer = null;
  var modalOpen = false;
  var modalMode = "";
  var lastFocusedElement = null;
  var revealObserver = null;
  var selectedRating = 5;

  /* ---------- 4. Cart ---------- */

  function findCartLineIn(lines, id) {
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].id === id) {
        return lines[i];
      }
    }
    return null;
  }

  function findCartLine(id) {
    return findCartLineIn(cart, id);
  }

  function getCartItems() {
    var items = [];
    for (var i = 0; i < cart.length; i++) {
      var product = findProduct(cart[i].id);
      if (product) {
        items.push({
          product: product,
          qty: cart[i].qty,
          lineTotal: product.price * cart[i].qty
        });
      }
    }
    return items;
  }

  function getCartTotals() {
    var items = getCartItems();
    var subtotal = 0;
    var count = 0;
    for (var i = 0; i < items.length; i++) {
      subtotal += items[i].lineTotal;
      count += items[i].qty;
    }
    var rate = activePromo && PROMO_CODES[activePromo] ? PROMO_CODES[activePromo] : 0;
    var discount = Math.round(subtotal * rate);
    var discounted = subtotal - discount;
    var shipping = 0;
    if (items.length > 0) {
      shipping = discounted >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    }
    return {
      items: items,
      count: count,
      subtotal: subtotal,
      discount: discount,
      discounted: discounted,
      shipping: shipping,
      total: discounted + shipping
    };
  }

  function saveCart() {
    writeStorage(STORAGE_KEYS.cart, cart);
  }

  function updateBadges() {
    var totals = getCartTotals();
    countEl.textContent = String(totals.count);
    cartLink.setAttribute("aria-label", "Go to cart, " + totals.count + (totals.count === 1 ? " item" : " items"));
    wishlistCount.textContent = String(wishlist.length);
    wishlistBtn.setAttribute("aria-label", "Open wishlist, " + wishlist.length +
      (wishlist.length === 1 ? " item" : " items"));
  }

  function pulseBadge(element) {
    element.classList.remove("pulse");
    void element.offsetWidth;
    element.classList.add("pulse");
  }

  function setPromoMessage(message, type) {
    promoMsg.textContent = message;
    promoMsg.className = "promo-msg" + (type ? " " + type : "");
  }

  function renderCart() {
    var totals = getCartTotals();
    var html = "";

    for (var i = 0; i < totals.items.length; i++) {
      var item = totals.items[i];
      var product = item.product;
      var maxAllowed = Math.min(product.stock, MAX_QTY);
      html += '<article class="cart-item" data-id="' + product.id + '">' +
        '<img src="' + product.image + '" alt="' + escapeHtml(product.name) + '">' +
        '<div class="cart-item-info">' +
        '<h3>' + escapeHtml(product.name) + '</h3>' +
        '<p class="cart-item-price">' + formatEGP(product.price) + ' each</p>' +
        '<div class="qty-controls" aria-label="Quantity for ' + escapeHtml(product.name) + '">' +
        '<button type="button" data-cart-action="minus" data-id="' + product.id + '" aria-label="Decrease quantity"' +
        (item.qty <= 1 ? " disabled" : "") + '>&minus;</button>' +
        '<span class="qty-value" aria-live="polite">' + item.qty + '</span>' +
        '<button type="button" data-cart-action="plus" data-id="' + product.id + '" aria-label="Increase quantity"' +
        (item.qty >= maxAllowed ? " disabled" : "") + '>+</button>' +
        '</div>' +
        '</div>' +
        '<div class="cart-item-total">' +
        '<strong>' + formatEGP(item.lineTotal) + '</strong>' +
        '<button type="button" class="remove-btn" data-cart-action="remove" data-id="' + product.id + '">Remove</button>' +
        '</div>' +
        '</article>';
    }

    cartList.innerHTML = html;

    var isEmpty = totals.items.length === 0;
    emptyMsg.classList.toggle("hidden", !isEmpty);
    cartSummary.classList.toggle("hidden", isEmpty);

    subtotalValue.textContent = formatEGP(totals.subtotal);
    discountRow.classList.toggle("hidden", totals.discount === 0);
    discountLabel.textContent = activePromo || "Promo";
    discountValue.textContent = "\u2212" + formatEGP(totals.discount);
    shippingValue.textContent = totals.shipping === 0 ? (isEmpty ? "0 EGP" : "Free") : formatEGP(totals.shipping);
    totalEl.textContent = formatEGP(totals.total);

    var remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - totals.discounted);
    if (isEmpty) {
      shippingText.textContent = "Free shipping on orders over " + formatEGP(FREE_SHIPPING_THRESHOLD) + ".";
      shippingBar.style.width = "0%";
    } else if (remaining === 0) {
      shippingText.textContent = "You have unlocked free shipping!";
      shippingBar.style.width = "100%";
    } else {
      shippingText.textContent = "Add " + formatEGP(remaining) + " more to get free shipping.";
      shippingBar.style.width = Math.min(100, totals.discounted / FREE_SHIPPING_THRESHOLD * 100) + "%";
    }

    promoInput.disabled = activePromo !== "";
    removePromoBtn.classList.toggle("hidden", activePromo === "");
    if (activePromo) {
      promoInput.value = activePromo;
    }

    updateBadges();
  }

  function addToCart(id) {
    var product = findProduct(id);
    var line;
    if (!product) {
      return;
    }
    if (product.stock <= 0) {
      showToast("Sorry, " + product.name + " is out of stock.", "error");
      return;
    }
    var maxAllowed = Math.min(product.stock, MAX_QTY);
    line = findCartLine(id);
    if (line) {
      if (line.qty >= maxAllowed) {
        showToast("Only " + maxAllowed + " of this item are available.", "error");
        return;
      }
      line.qty += 1;
    } else {
      cart.push({ id: id, qty: 1 });
    }
    saveCart();
    renderCart();
    pulseBadge(countEl);
    showToast(product.name + " added to cart.");
  }

  function changeQuantity(id, delta) {
    var line = findCartLine(id);
    var product = findProduct(id);
    if (!line || !product) {
      return;
    }
    var maxAllowed = Math.min(product.stock, MAX_QTY);
    var next = line.qty + delta;
    if (next > maxAllowed) {
      showToast("Only " + maxAllowed + " of this item are available.", "error");
      return;
    }
    if (next < 1) {
      next = 1;
    }
    line.qty = next;
    saveCart();
    renderCart();

    // Keep keyboard focus on the same control after the cart is re-rendered.
    var focusAction = delta > 0 ? "plus" : "minus";
    var focusTarget = cartList.querySelector('[data-cart-action="' + focusAction + '"][data-id="' + id + '"]');
    if (focusTarget && !focusTarget.disabled) {
      focusTarget.focus();
    }
  }

  function removeFromCart(id) {
    var line = findCartLine(id);
    if (!line) {
      return;
    }
    var product = findProduct(id);
    cart.splice(cart.indexOf(line), 1);
    saveCart();
    renderCart();
    showToast((product ? product.name : "Item") + " removed from cart.", "info");
  }

  function clearCart(silent) {
    cart.length = 0;
    activePromo = "";
    writeStorage(STORAGE_KEYS.cart, []);
    writeStorage(STORAGE_KEYS.promo, "");
    promoInput.value = "";
    promoInput.disabled = false;
    removePromoBtn.classList.add("hidden");
    setPromoMessage("", "");
    renderCart();
    if (!silent) {
      showToast("Cart cleared.", "info");
    }
  }

  cartList.addEventListener("click", function (event) {
    var button = event.target.closest("[data-cart-action]");
    if (!button) {
      return;
    }
    var id = Number(button.getAttribute("data-id"));
    var action = button.getAttribute("data-cart-action");
    if (action === "plus") {
      changeQuantity(id, 1);
    } else if (action === "minus") {
      changeQuantity(id, -1);
    } else if (action === "remove") {
      removeFromCart(id);
    }
  });

  clearBtn.addEventListener("click", function () {
    clearCart(false);
  });

  promoForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var code = promoInput.value.trim().toUpperCase();
    if (code === "") {
      setPromoMessage("Enter a promo code first.", "error");
      promoInput.focus();
      return;
    }
    if (PROMO_CODES[code]) {
      activePromo = code;
      writeStorage(STORAGE_KEYS.promo, activePromo);
      renderCart();
      setPromoMessage("Code " + code + " applied: " + Math.round(PROMO_CODES[code] * 100) + "% off.", "success");
      showToast("Promo code applied.");
    } else {
      activePromo = "";
      writeStorage(STORAGE_KEYS.promo, "");
      renderCart();
      setPromoMessage("Invalid promo code. Try FLONA10.", "error");
      showToast("That promo code is not valid.", "error");
    }
  });

  removePromoBtn.addEventListener("click", function () {
    activePromo = "";
    writeStorage(STORAGE_KEYS.promo, "");
    promoInput.disabled = false;
    promoInput.value = "";
    setPromoMessage("Promo code removed.", "");
    renderCart();
  });

  /* ---------- 5. Wishlist ---------- */

  function isWishlisted(id) {
    return wishlist.indexOf(id) !== -1;
  }

  function syncWishlistButtons() {
    var buttons = document.querySelectorAll("[data-wish-action]");
    for (var i = 0; i < buttons.length; i++) {
      var button = buttons[i];
      var id = Number(button.getAttribute("data-id"));
      var active = isWishlisted(id);
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
      var label = button.querySelector("[data-wish-label]");
      var product = findProduct(id);
      if (label) {
        label.textContent = active ? "Saved to wishlist" : "Save to wishlist";
      }
      if (button.classList.contains("wish-btn") && product) {
        button.setAttribute("aria-label",
          (active ? "Remove " : "Add ") + product.name + (active ? " from" : " to") + " wishlist");
      }
    }
  }

  function toggleWishlist(id) {
    var product = findProduct(id);
    if (!product) {
      return;
    }
    var index = wishlist.indexOf(id);
    var added;
    if (index === -1) {
      wishlist.push(id);
      added = true;
    } else {
      wishlist.splice(index, 1);
      added = false;
    }
    writeStorage(STORAGE_KEYS.wishlist, wishlist);
    updateBadges();
    pulseBadge(wishlistCount);
    syncWishlistButtons();
    showToast(added ? product.name + " saved to wishlist." : product.name + " removed from wishlist.",
      added ? "" : "info");

    if (modalOpen && modalMode === "wishlist") {
      modalBody.innerHTML = buildWishlistHtml();
      syncWishlistButtons();
      var closeButton = modalPanel.querySelector(".modal-close");
      if (closeButton) {
        closeButton.focus();
      }
    }
  }

  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-wish-action]");
    if (button) {
      toggleWishlist(Number(button.getAttribute("data-id")));
    }
  });

  function buildWishlistHtml() {
    var html = '<h2 id="modalTitle">Wishlist (' + wishlist.length + ')</h2>';
    if (wishlist.length === 0) {
      return html + '<div class="empty-state">' +
        '<svg class="empty-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<path d="M12 20.3 4.9 13.4a4.8 4.8 0 0 1 0-6.9 4.9 4.9 0 0 1 7 0l.1.1.1-.1a4.9 4.9 0 0 1 7 0 4.8 4.8 0 0 1 0 6.9Z" ' +
        'fill="none" stroke="currentColor" stroke-width="1.6"></path></svg>' +
        '<h3>Your wishlist is empty</h3>' +
        '<p>Tap the heart on any product to save it for later.</p>' +
        '<button type="button" class="ghost-btn" data-modal-action="browse">Browse products</button>' +
        '</div>';
    }

    html += '<div class="wishlist-items">';
    for (var i = 0; i < wishlist.length; i++) {
      var product = findProduct(wishlist[i]);
      if (!product) {
        continue;
      }
      var soldOut = product.stock <= 0;
      html += '<div class="wishlist-item">' +
        '<img src="' + product.image + '" alt="' + escapeHtml(product.name) + '">' +
        '<div class="wishlist-item-info">' +
        '<h3>' + escapeHtml(product.name) + '</h3>' +
        '<p>' + escapeHtml(product.category) + ' &middot; ' + formatEGP(product.price) + '</p>' +
        '</div>' +
        '<div class="wishlist-item-actions">' +
        '<button type="button" data-modal-action="add" data-id="' + product.id + '"' +
        (soldOut ? ' disabled' : '') + '>' + (soldOut ? "Out of stock" : "Add to cart") + '</button>' +
        '<button type="button" class="ghost-btn" data-modal-action="unwish" data-id="' + product.id + '">Remove</button>' +
        '</div>' +
        '</div>';
    }
    return html + "</div>";
  }

  function openWishlistModal() {
    openModal(buildWishlistHtml(), "wishlist");
  }

  /* ---------- 6. Product rendering, search, filter and sort ---------- */

  function getVisibleProducts() {
    var list = [];
    for (var i = 0; i < PRODUCTS.length; i++) {
      var product = PRODUCTS[i];
      if (filters.category !== "all" && product.category !== filters.category) {
        continue;
      }
      if (filters.search !== "" && product.name.toLowerCase().indexOf(filters.search) === -1) {
        continue;
      }
      if (product.price > filters.maxPrice) {
        continue;
      }
      list.push(product);
    }

    if (filters.sort === "price-asc") {
      list.sort(function (a, b) { return a.price - b.price; });
    } else if (filters.sort === "price-desc") {
      list.sort(function (a, b) { return b.price - a.price; });
    } else if (filters.sort === "name-asc") {
      list.sort(function (a, b) { return a.name.localeCompare(b.name); });
    } else if (filters.sort === "discount") {
      list.sort(function (a, b) {
        var difference = discountPercent(b) - discountPercent(a);
        return difference !== 0 ? difference : a.price - b.price;
      });
    } else {
      list.sort(function (a, b) { return a.id - b.id; });
    }
    return list;
  }

  function buildProductCard(product) {
    var discount = discountPercent(product);
    var soldOut = product.stock <= 0;
    var wishlisted = isWishlisted(product.id);
    var card = document.createElement("article");
    card.className = "card reveal";
    card.setAttribute("data-id", String(product.id));

    card.innerHTML =
      '<div class="card-image is-loading">' +
      '<img src="' + product.image + '" alt="' + escapeHtml(product.name) + '" loading="lazy">' +
      (discount > 0 ? '<div class="persent">-' + discount + '%</div>' : '') +
      (soldOut ? '<div class="soldout">Out of stock</div>' : '') +
      '<button type="button" class="wish-btn' + (wishlisted ? ' active' : '') + '" data-wish-action ' +
      'data-id="' + product.id + '" aria-pressed="' + (wishlisted ? "true" : "false") + '" ' +
      'aria-label="' + (wishlisted ? "Remove " : "Add ") + escapeHtml(product.name) +
      (wishlisted ? " from" : " to") + ' wishlist">' + HEART_SVG + '</button>' +
      '<button type="button" class="quick-view" data-action="quick-view" data-id="' + product.id + '">Quick view</button>' +
      '</div>' +
      '<div class="card-info">' +
      '<h3 class="name">' + escapeHtml(product.name) + '</h3>' +
      '<small class="type">' + escapeHtml(product.category) + '</small>' +
      '<div class="rating">' + starsMarkup(product.rating) + '<span>' + product.rating.toFixed(1) + '</span></div>' +
      '<div class="price">' +
      (product.oldPrice ? '<del class="old-price">' + formatEGP(product.oldPrice) + '</del> ' : '') +
      '<span class="new-price">' + formatEGP(product.price) + '</span>' +
      '</div>' +
      '</div>' +
      '<div class="card-button">' +
      '<button type="button" data-action="add" data-id="' + product.id + '"' +
      (soldOut ? " disabled" : "") + '>' + (soldOut ? "Out of stock" : "Add to cart") + '</button>' +
      '</div>';

    var imageBox = card.querySelector(".card-image");
    var image = card.querySelector("img");
    var markLoaded = function () {
      imageBox.classList.remove("is-loading");
      imageBox.classList.add("is-loaded");
    };
    if (image.complete && image.naturalWidth > 0) {
      markLoaded();
    } else {
      image.addEventListener("load", markLoaded);
      image.addEventListener("error", markLoaded);
    }
    return card;
  }

  function renderProducts() {
    var list = getVisibleProducts();
    productGrid.innerHTML = "";
    noProducts.classList.toggle("hidden", list.length !== 0);
    productGrid.classList.toggle("hidden", list.length === 0);
    resultsLine.textContent = list.length === 0
      ? "No products match your filters."
      : "Showing " + list.length + " of " + PRODUCTS.length + " products";

    var fragment = document.createDocumentFragment();
    for (var i = 0; i < list.length; i++) {
      fragment.appendChild(buildProductCard(list[i]));
    }
    productGrid.appendChild(fragment);

    var renderedCards = productGrid.querySelectorAll(".card");
    for (var j = 0; j < renderedCards.length; j++) {
      observeReveal(renderedCards[j]);
    }
    syncWishlistButtons();
  }

  function resetFilters() {
    filters.search = "";
    filters.category = "all";
    filters.sort = "default";
    filters.maxPrice = DEFAULT_MAX_PRICE;
    searchInput.value = "";
    categoryFilter.value = "all";
    sortSelect.value = "default";
    maxPrice.value = String(DEFAULT_MAX_PRICE);
    maxPriceValue.textContent = formatEGP(DEFAULT_MAX_PRICE);
    renderProducts();
  }

  productGrid.addEventListener("click", function (event) {
    var button = event.target.closest("[data-action]");
    if (!button) {
      return;
    }
    var id = Number(button.getAttribute("data-id"));
    var action = button.getAttribute("data-action");
    if (action === "add") {
      addToCart(id);
    } else if (action === "quick-view") {
      openQuickView(id);
    }
  });

  searchInput.addEventListener("input", function () {
    filters.search = searchInput.value.trim().toLowerCase();
    renderProducts();
  });

  categoryFilter.addEventListener("change", function () {
    filters.category = categoryFilter.value;
    renderProducts();
  });

  sortSelect.addEventListener("change", function () {
    filters.sort = sortSelect.value;
    renderProducts();
  });

  maxPrice.addEventListener("input", function () {
    filters.maxPrice = Number(maxPrice.value);
    maxPriceValue.textContent = formatEGP(filters.maxPrice);
    renderProducts();
  });

  resetFiltersBtn.addEventListener("click", resetFilters);
  emptyResetBtn.addEventListener("click", resetFilters);

  var categoryLinks = document.querySelectorAll("[data-category]");
  for (var linkIndex = 0; linkIndex < categoryLinks.length; linkIndex++) {
    categoryLinks[linkIndex].addEventListener("click", function () {
      var category = this.getAttribute("data-category");
      filters.category = category;
      categoryFilter.value = category;
      renderProducts();
      closeMenu();
    });
  }

  /* ---------- 7. Quick view and shared modal ---------- */

  function buildQuickViewHtml(product) {
    var soldOut = product.stock <= 0;
    var wishlisted = isWishlisted(product.id);
    return '<div class="qv-grid">' +
      '<img src="' + product.image + '" alt="' + escapeHtml(product.name) + '">' +
      '<div class="qv-info">' +
      '<span class="type">' + escapeHtml(product.category) + '</span>' +
      '<h2 id="modalTitle">' + escapeHtml(product.name) + '</h2>' +
      '<div class="rating">' + starsMarkup(product.rating) + '<span>' + product.rating.toFixed(1) + ' / 5</span></div>' +
      '<div class="price">' +
      (product.oldPrice ? '<del class="old-price">' + formatEGP(product.oldPrice) + '</del> ' : '') +
      '<span class="new-price">' + formatEGP(product.price) + '</span>' +
      '</div>' +
      (soldOut
        ? '<p class="qv-stock out-of-stock">Sold out</p>'
        : '<p class="qv-stock in-stock">In stock &middot; ' + product.stock + ' available</p>') +
      '<p class="qv-desc">' + escapeHtml(product.description) + '</p>' +
      '<div class="qv-actions">' +
      '<button type="button" data-modal-action="add" data-id="' + product.id + '"' +
      (soldOut ? " disabled" : "") + '>' + (soldOut ? "Out of stock" : "Add to cart") + '</button>' +
      '<button type="button" class="ghost-btn' + (wishlisted ? " active" : "") + '" data-wish-action data-id="' +
      product.id + '" aria-pressed="' + (wishlisted ? "true" : "false") + '">' +
      '<span data-wish-label>' + (wishlisted ? "Saved to wishlist" : "Save to wishlist") + '</span></button>' +
      '</div>' +
      '</div>' +
      '</div>';
  }

  function openQuickView(id) {
    var product = findProduct(id);
    if (!product) {
      return;
    }
    openModal(buildQuickViewHtml(product), "quick");
  }

  function getFocusableElements() {
    var selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
      'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    var nodes = modalPanel.querySelectorAll(selector);
    var elements = [];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].offsetParent !== null) {
        elements.push(nodes[i]);
      }
    }
    return elements;
  }

  function onModalKeydown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }
    var elements = getFocusableElements();
    if (elements.length === 0) {
      event.preventDefault();
      return;
    }
    var first = elements[0];
    var last = elements[elements.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first || !modalPanel.contains(document.activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !modalPanel.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  }

  function openModal(html, mode) {
    closeMenu();
    modalBody.innerHTML = html;
    modalMode = mode || "";
    lastFocusedElement = document.activeElement;
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    modal.classList.add("open");
    document.body.classList.add("modal-open");
    modalOpen = true;
    syncWishlistButtons();
    document.addEventListener("keydown", onModalKeydown);
    window.setTimeout(function () {
      if (!modalOpen) {
        return;
      }
      var target = modalBody.querySelector("[data-autofocus]") || modalPanel.querySelector(".modal-close");
      if (target) {
        target.focus();
      }
    }, 30);
  }

  function closeModal() {
    if (!modalOpen) {
      return;
    }
    modalOpen = false;
    modal.classList.remove("open");
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    document.removeEventListener("keydown", onModalKeydown);
    modalBody.innerHTML = "";
    modalMode = "";
    if (lastFocusedElement && document.contains(lastFocusedElement) && lastFocusedElement.focus) {
      lastFocusedElement.focus();
    }
    lastFocusedElement = null;
  }

  modal.addEventListener("click", function (event) {
    if (event.target.hasAttribute("data-close-modal")) {
      closeModal();
    }
  });

  modalBody.addEventListener("click", function (event) {
    var button = event.target.closest("[data-modal-action]");
    if (!button) {
      return;
    }
    var action = button.getAttribute("data-modal-action");
    var id = Number(button.getAttribute("data-id"));
    if (action === "add") {
      addToCart(id);
    } else if (action === "unwish") {
      toggleWishlist(id);
    } else if (action === "browse" || action === "continue-shopping") {
      closeModal();
      scrollToId("shop");
    } else if (action === "view-orders") {
      closeModal();
      scrollToId("orders");
    }
  });

  function scrollToId(id) {
    var element = document.getElementById(id);
    if (!element) {
      return;
    }
    if (prefersReducedMotion) {
      element.scrollIntoView({ block: "start" });
    } else {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  /* ---------- 8. Checkout and payment validation ---------- */

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function isValidPhone(value) {
    var cleaned = value.replace(/[\s\-()]/g, "");
    return /^\+?\d{10,15}$/.test(cleaned);
  }

  function isValidCardNumber(digits) {
    if (!/^\d{16}$/.test(digits)) {
      return false;
    }
    var sum = 0;
    var double = false;
    for (var i = digits.length - 1; i >= 0; i--) {
      var digit = Number(digits.charAt(i));
      if (double) {
        digit *= 2;
        if (digit > 9) {
          digit -= 9;
        }
      }
      sum += digit;
      double = !double;
    }
    return sum % 10 === 0;
  }

  function isValidExpiry(value) {
    var match = /^(\d{2})\/(\d{2})$/.exec(value);
    if (!match) {
      return false;
    }
    var month = Number(match[1]);
    var year = 2000 + Number(match[2]);
    if (month < 1 || month > 12) {
      return false;
    }
    var now = new Date();
    return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
  }

  function isValidWallet(value) {
    var cleaned = value.replace(/[\s\-()]/g, "");
    return /^01[0125]\d{8}$/.test(cleaned);
  }

  function setFieldError(input, errorElement, message) {
    errorElement.textContent = message;
    input.setAttribute("aria-invalid", "true");
  }

  function clearFieldError(input, errorElement) {
    errorElement.textContent = "";
    input.removeAttribute("aria-invalid");
  }

  function clearAllFieldErrors() {
    clearFieldError(nameInput, nameError);
    clearFieldError(emailInput, emailError);
    clearFieldError(phoneInput, phoneError);
    clearFieldError(cardNumber, cardNumberError);
    clearFieldError(cardExpiry, cardExpiryError);
    clearFieldError(cardCvv, cardCvvError);
    clearFieldError(walletNumber, walletError);
    formError.textContent = "";
  }

  function updatePaymentFields() {
    var method = paymentSelect.value;
    cardFields.classList.toggle("hidden", method !== "Credit card");
    walletFields.classList.toggle("hidden", method !== "Vodafone Cash");
    if (method !== "Credit card") {
      clearFieldError(cardNumber, cardNumberError);
      clearFieldError(cardExpiry, cardExpiryError);
      clearFieldError(cardCvv, cardCvvError);
    }
    if (method !== "Vodafone Cash") {
      clearFieldError(walletNumber, walletError);
    }
    formError.textContent = "";
  }

  function validateCheckout() {
    clearAllFieldErrors();
    var valid = true;
    var firstInvalid = null;
    var name = nameInput.value.trim();
    var email = emailInput.value.trim();
    var phone = phoneInput.value.trim();
    var method = paymentSelect.value;

    if (cart.length === 0) {
      formError.textContent = "Add something to your cart before placing an order.";
      return false;
    }

    if (name.length < 2) {
      setFieldError(nameInput, nameError, "Please enter your full name.");
      if (!firstInvalid) { firstInvalid = nameInput; }
      valid = false;
    }
    if (!isValidEmail(email)) {
      setFieldError(emailInput, emailError, "Enter a valid email like name@email.com.");
      if (!firstInvalid) { firstInvalid = emailInput; }
      valid = false;
    }
    if (!isValidPhone(phone)) {
      setFieldError(phoneInput, phoneError, "Enter a valid phone number (10 to 15 digits).");
      if (!firstInvalid) { firstInvalid = phoneInput; }
      valid = false;
    }

    if (method === "Credit card") {
      var digits = cardNumber.value.replace(/\D/g, "");
      if (!isValidCardNumber(digits)) {
        setFieldError(cardNumber, cardNumberError, "Enter a valid 16-digit card number.");
        if (!firstInvalid) { firstInvalid = cardNumber; }
        valid = false;
      }
      if (!isValidExpiry(cardExpiry.value.trim())) {
        setFieldError(cardExpiry, cardExpiryError, "Use MM/YY and a date that has not passed.");
        if (!firstInvalid) { firstInvalid = cardExpiry; }
        valid = false;
      }
      if (!/^\d{3,4}$/.test(cardCvv.value.trim())) {
        setFieldError(cardCvv, cardCvvError, "CVV must be 3 or 4 digits.");
        if (!firstInvalid) { firstInvalid = cardCvv; }
        valid = false;
      }
    } else if (method === "Vodafone Cash") {
      if (!isValidWallet(walletNumber.value.trim())) {
        setFieldError(walletNumber, walletError, "Enter a valid Egyptian mobile number, e.g. 01012345678.");
        if (!firstInvalid) { firstInvalid = walletNumber; }
        valid = false;
      }
    }

    if (!valid && firstInvalid) {
      firstInvalid.focus();
    }
    return valid;
  }

  function createOrderNumber() {
    var now = new Date();
    var stamp = String(now.getFullYear()) + pad2(now.getMonth() + 1) + pad2(now.getDate());
    var tail = String(Math.floor(Math.random() * 9000) + 1000);
    return "FL-" + stamp + "-" + tail;
  }

  function getPaymentReference(method) {
    if (method === "Credit card") {
      var cardDigits = cardNumber.value.replace(/\D/g, "");
      return "Card ending " + cardDigits.slice(-4);
    }
    if (method === "Vodafone Cash") {
      var walletDigits = walletNumber.value.replace(/\D/g, "");
      return "Wallet ending " + walletDigits.slice(-4);
    }
    return "Pay on delivery";
  }

  function resetCheckoutForm() {
    checkoutForm.reset();
    paymentSelect.selectedIndex = 0;
    cardNumber.value = "";
    cardExpiry.value = "";
    cardCvv.value = "";
    walletNumber.value = "";
    updatePaymentFields();
    clearAllFieldErrors();
  }

  checkoutForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!validateCheckout()) {
      return;
    }

    var totals = getCartTotals();
    var method = paymentSelect.value;
    var order = {
      id: createOrderNumber(),
      date: new Date().toISOString(),
      items: [],
      subtotal: totals.subtotal,
      discount: totals.discount,
      promo: activePromo,
      shipping: totals.shipping,
      total: totals.total,
      payment: method,
      paymentReference: getPaymentReference(method),
      customer: {
        name: nameInput.value.trim(),
        email: emailInput.value.trim(),
        phone: phoneInput.value.trim()
      }
    };

    for (var i = 0; i < totals.items.length; i++) {
      order.items.push({
        id: totals.items[i].product.id,
        name: totals.items[i].product.name,
        price: totals.items[i].product.price,
        qty: totals.items[i].qty
      });
    }

    orders.unshift(order);
    if (orders.length > MAX_ORDERS) {
      orders.length = MAX_ORDERS;
    }
    writeStorage(STORAGE_KEYS.orders, orders);

    clearCart(true);
    resetCheckoutForm();
    renderOrders();
    openOrderModal(order);
  });

  cardNumber.addEventListener("input", function () {
    var digits = cardNumber.value.replace(/\D/g, "").slice(0, 16);
    cardNumber.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
  });

  cardExpiry.addEventListener("input", function () {
    var digits = cardExpiry.value.replace(/\D/g, "").slice(0, 4);
    cardExpiry.value = digits.length >= 3 ? digits.slice(0, 2) + "/" + digits.slice(2) : digits;
  });

  cardCvv.addEventListener("input", function () {
    cardCvv.value = cardCvv.value.replace(/\D/g, "").slice(0, 4);
  });

  paymentSelect.addEventListener("change", updatePaymentFields);

  var checkoutFields = [
    { input: nameInput, error: nameError },
    { input: emailInput, error: emailError },
    { input: phoneInput, error: phoneError },
    { input: cardNumber, error: cardNumberError },
    { input: cardExpiry, error: cardExpiryError },
    { input: cardCvv, error: cardCvvError },
    { input: walletNumber, error: walletError }
  ];
  for (var fieldIndex = 0; fieldIndex < checkoutFields.length; fieldIndex++) {
    (function (pair) {
      function clear() {
        clearFieldError(pair.input, pair.error);
        formError.textContent = "";
      }
      pair.input.addEventListener("input", clear);
      pair.input.addEventListener("change", clear);
    })(checkoutFields[fieldIndex]);
  }

  /* ---------- 9. Orders ---------- */

  function openOrderModal(order) {
    var html = '<div class="order-confirm">' +
      '<div class="order-success-icon"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="m5 12 4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.2" ' +
      'stroke-linecap="round" stroke-linejoin="round"></path></svg></div>' +
      '<h2 id="modalTitle">Thank you, ' + escapeHtml(order.customer.name.split(" ")[0]) + '!</h2>' +
      '<p class="order-ref">Order <strong>' + escapeHtml(order.id) + '</strong> placed on ' +
      escapeHtml(formatDate(order.date)) + '</p>' +
      '<div class="confirm-box"><h3>Items</h3><ul class="confirm-items">';

    for (var i = 0; i < order.items.length; i++) {
      var item = order.items[i];
      html += '<li><span>' + item.qty + ' &times; ' + escapeHtml(item.name) + '</span>' +
        '<span>' + formatEGP(item.price * item.qty) + '</span></li>';
    }

    html += '</ul><div class="confirm-totals">' +
      '<div class="summary-row"><span>Subtotal</span><span>' + formatEGP(order.subtotal) + '</span></div>';

    if (order.discount > 0) {
      html += '<div class="summary-row"><span>Discount (' + escapeHtml(order.promo) + ')</span><span>\u2212' +
        formatEGP(order.discount) + '</span></div>';
    }

    html += '<div class="summary-row"><span>Shipping</span><span>' +
      (order.shipping === 0 ? "Free" : formatEGP(order.shipping)) + '</span></div>' +
      '<div class="summary-row confirm-total"><span>Total</span><span>' + formatEGP(order.total) + '</span></div>' +
      '</div></div>' +
      '<p class="confirm-meta">Payment: <strong>' + escapeHtml(order.payment) + '</strong> &middot; ' +
      escapeHtml(order.paymentReference) + '<br>Delivering to <strong>' + escapeHtml(order.customer.email) +
      '</strong></p>' +
      '<div class="modal-actions">' +
      '<button type="button" data-modal-action="continue-shopping" data-autofocus>Continue shopping</button>' +
      '<button type="button" class="ghost-btn" data-modal-action="view-orders">View my orders</button>' +
      '</div></div>';

    openModal(html, "order");
  }

  function renderOrders() {
    ordersList.innerHTML = "";
    noOrders.classList.toggle("hidden", orders.length > 0);

    for (var i = 0; i < orders.length; i++) {
      var order = orders[i];
      var details = document.createElement("details");
      details.className = "order-card";
      var html = '<summary>' +
        '<span class="order-number">' + escapeHtml(order.id) + '</span>' +
        '<span class="order-date">' + escapeHtml(formatDate(order.date)) + '</span>' +
        '<span class="order-total">' + formatEGP(order.total) + '</span>' +
        '</summary>' +
        '<div class="order-body"><h4>Items</h4><ul class="order-items">';

      for (var j = 0; j < order.items.length; j++) {
        var item = order.items[j];
        html += '<li><span>' + item.qty + ' &times; ' + escapeHtml(item.name) + '</span>' +
          '<span class="order-line-price">' + formatEGP(item.price * item.qty) + '</span></li>';
      }

      html += '</ul><div class="order-meta">' +
        '<span>Subtotal: <strong>' + formatEGP(order.subtotal) + '</strong></span>' +
        '<span>Discount: <strong>' + (order.discount > 0 ? "\u2212" + formatEGP(order.discount) : "None") +
        '</strong></span>' +
        '<span>Shipping: <strong>' + (order.shipping === 0 ? "Free" : formatEGP(order.shipping)) + '</strong></span>' +
        '<span>Total: <strong>' + formatEGP(order.total) + '</strong></span>' +
        '<span>Payment: <strong>' + escapeHtml(order.payment) + '</strong></span>' +
        '<span>Reference: <strong>' + escapeHtml(order.paymentReference) + '</strong></span>' +
        '<span>Customer: <strong>' + escapeHtml(order.customer.name) + '</strong></span>' +
        '<span>Phone: <strong>' + escapeHtml(order.customer.phone) + '</strong></span>' +
        '</div></div>';
      details.innerHTML = html;
      ordersList.appendChild(details);
    }
  }

  /* ---------- 10. Reviews ---------- */

  function getAverageRating() {
    if (reviews.length === 0) {
      return 0;
    }
    var total = 0;
    for (var i = 0; i < reviews.length; i++) {
      total += reviews[i].rating;
    }
    return total / reviews.length;
  }

  function renderReviewSummary() {
    var average = getAverageRating();
    reviewSummary.innerHTML = '<span class="average">' + average.toFixed(1) + '</span>' +
      '<span>' + starsMarkup(average) + '<br>' + reviews.length +
      (reviews.length === 1 ? " review" : " reviews") + '</span>';
  }

  function renderReviews() {
    var sorted = reviews.slice();
    sorted.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });

    reviewList.innerHTML = "";
    if (sorted.length === 0) {
      reviewList.innerHTML = '<div class="empty-state"><h3>No reviews yet</h3>' +
        '<p>Be the first to share your thoughts.</p></div>';
      renderReviewSummary();
      return;
    }

    for (var i = 0; i < sorted.length; i++) {
      var review = sorted[i];
      var card = document.createElement("article");
      card.className = "review";

      var head = document.createElement("div");
      head.className = "review-head";

      var author = document.createElement("span");
      author.className = "review-author";
      author.textContent = review.name;

      var date = document.createElement("time");
      date.className = "review-date";
      date.setAttribute("datetime", review.date);
      date.textContent = formatDate(review.date);

      var text = document.createElement("p");
      text.className = "review-text";
      text.textContent = review.text;

      var stars = document.createElement("span");
      stars.innerHTML = starsMarkup(review.rating);

      head.appendChild(author);
      head.appendChild(stars);
      head.appendChild(date);
      card.appendChild(head);
      card.appendChild(text);
      reviewList.appendChild(card);
    }
    renderReviewSummary();
  }

  function paintStars(value) {
    var labels = ratingOptions.querySelectorAll("label");
    for (var i = 0; i < labels.length; i++) {
      var labelValue = Number(labels[i].getAttribute("data-value"));
      labels[i].classList.toggle("active", labelValue <= value);
    }
  }

  function setRating(value) {
    selectedRating = value;
    var radios = ratingOptions.querySelectorAll('input[name="reviewRating"]');
    for (var i = 0; i < radios.length; i++) {
      radios[i].checked = Number(radios[i].value) === value;
    }
    paintStars(value);
  }

  ratingOptions.addEventListener("change", function (event) {
    if (event.target.name === "reviewRating") {
      selectedRating = Number(event.target.value);
      paintStars(selectedRating);
    }
  });

  var ratingLabels = ratingOptions.querySelectorAll("label");
  for (var ratingIndex = 0; ratingIndex < ratingLabels.length; ratingIndex++) {
    (function (label) {
      label.addEventListener("mouseenter", function () {
        paintStars(Number(label.getAttribute("data-value")));
      });
      label.addEventListener("mouseleave", function () {
        paintStars(selectedRating);
      });
    })(ratingLabels[ratingIndex]);
  }

  reviewForm.addEventListener("submit", function (event) {
    event.preventDefault();
    revNameError.textContent = "";
    revTextError.textContent = "";
    revName.removeAttribute("aria-invalid");
    revText.removeAttribute("aria-invalid");

    var name = revName.value.trim();
    var text = revText.value.trim();
    var valid = true;

    if (name.length < 2) {
      revNameError.textContent = "Please write your name.";
      revName.setAttribute("aria-invalid", "true");
      revName.focus();
      valid = false;
    }
    if (text.length < 3) {
      revTextError.textContent = "Please write at least a few words.";
      revText.setAttribute("aria-invalid", "true");
      if (valid) {
        revText.focus();
      }
      valid = false;
    }
    if (!valid) {
      return;
    }

    var review = {
      id: "r-" + Date.now(),
      name: name,
      text: text,
      rating: selectedRating,
      date: new Date().toISOString()
    };
    reviews.unshift(review);
    writeStorage(STORAGE_KEYS.reviews, reviews);
    renderReviews();

    revName.value = "";
    revText.value = "";
    setRating(5);
    revName.focus();
    showToast("Thank you for your review!");
  });

  revName.addEventListener("input", function () {
    revNameError.textContent = "";
    revName.removeAttribute("aria-invalid");
  });

  revText.addEventListener("input", function () {
    revTextError.textContent = "";
    revText.removeAttribute("aria-invalid");
  });

  /* ---------- 11. Theme, navigation and page effects ---------- */

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var isDark = theme === "dark";
    themeBtn.setAttribute("aria-pressed", isDark ? "true" : "false");
    themeBtn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", isDark ? "#210e13" : "#561c26");
    }
  }

  var initialTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  applyTheme(initialTheme);

  themeBtn.addEventListener("click", function () {
    var current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    var next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    writeStorage(STORAGE_KEYS.theme, next);
  });

  function closeMenu() {
    primaryNav.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.setAttribute("aria-label", "Open menu");
  }

  function toggleMenu() {
    var isOpen = primaryNav.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    menuBtn.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
  }

  menuBtn.addEventListener("click", function (event) {
    event.stopPropagation();
    toggleMenu();
  });

  var navLinks = primaryNav.querySelectorAll("a");
  for (var navIndex = 0; navIndex < navLinks.length; navIndex++) {
    navLinks[navIndex].addEventListener("click", closeMenu);
  }

  document.addEventListener("click", function (event) {
    if (!primaryNav.classList.contains("open")) {
      return;
    }
    if (!primaryNav.contains(event.target) && !menuBtn.contains(event.target)) {
      closeMenu();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && primaryNav.classList.contains("open") && !modalOpen) {
      closeMenu();
      menuBtn.focus();
    }
  });

  window.addEventListener("resize", function () {
    if (window.innerWidth > 900) {
      closeMenu();
    }
  });

  wishlistBtn.addEventListener("click", openWishlistModal);
  backToTop.addEventListener("click", function () {
    if (prefersReducedMotion) {
      window.scrollTo(0, 0);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  function updateActiveNav() {
    var sections = ["home", "shop", "about", "orders", "reviews", "contact"];
    var current = "home";
    for (var i = 0; i < sections.length; i++) {
      var element = document.getElementById(sections[i]);
      if (element && element.getBoundingClientRect().top <= 140) {
        current = sections[i];
      }
    }
    var links = primaryNav.querySelectorAll("a[data-nav]");
    for (var j = 0; j < links.length; j++) {
      var isActive = links[j].getAttribute("href") === "#" + current;
      links[j].classList.toggle("active", isActive);
      if (isActive) {
        links[j].setAttribute("aria-current", "location");
      } else {
        links[j].removeAttribute("aria-current");
      }
    }
  }

  var scrollTicking = false;
  function onScroll() {
    if (scrollTicking) {
      return;
    }
    scrollTicking = true;
    window.requestAnimationFrame(function () {
      var scrollY = window.scrollY || window.pageYOffset;
      siteHeader.classList.toggle("scrolled", scrollY > 30);
      backToTop.hidden = scrollY < 500;
      updateActiveNav();
      scrollTicking = false;
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });

  function observeReveal(element) {
    if (!revealObserver) {
      element.classList.add("visible");
      return;
    }
    element.classList.add("reveal");
    revealObserver.observe(element);
  }

  function setupReveal() {
    if (prefersReducedMotion || !("IntersectionObserver" in window)) {
      var all = document.querySelectorAll(".reveal");
      for (var i = 0; i < all.length; i++) {
        all[i].classList.add("visible");
      }
      return;
    }
    revealObserver = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          entries[i].target.classList.add("visible");
          revealObserver.unobserve(entries[i].target);
        }
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });

    var targets = document.querySelectorAll(
      "#shop .section-container, .about-container, #why .section-container, " +
      "#cart .section-container, #orders .section-container, .review-container, " +
      "#contact .section-container, .footer-container"
    );
    for (var j = 0; j < targets.length; j++) {
      targets[j].classList.add("reveal");
      revealObserver.observe(targets[j]);
    }
  }

  /* ---------- 12. Newsletter, footer and initialisation ---------- */

  var faqItems = document.querySelectorAll(".faq-item");
  for (var faqIndex = 0; faqIndex < faqItems.length; faqIndex++) {
    (function (item) {
      item.addEventListener("toggle", function () {
        if (!item.open) {
          return;
        }
        for (var i = 0; i < faqItems.length; i++) {
          if (faqItems[i] !== item) {
            faqItems[i].open = false;
          }
        }
      });
    })(faqItems[faqIndex]);
  }

  newsletterForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var email = newsletterEmail.value.trim().toLowerCase();
    newsletterMsg.className = "newsletter-msg";

    if (!isValidEmail(email)) {
      newsletterMsg.textContent = "Please enter a valid email address.";
      newsletterMsg.className = "newsletter-msg error";
      newsletterEmail.setAttribute("aria-invalid", "true");
      newsletterEmail.focus();
      return;
    }
    if (subscribers.indexOf(email) !== -1) {
      newsletterMsg.textContent = "You are already subscribed with this email.";
      newsletterMsg.className = "newsletter-msg error";
      return;
    }
    subscribers.push(email);
    writeStorage(STORAGE_KEYS.newsletter, subscribers);
    newsletterEmail.value = "";
    newsletterEmail.removeAttribute("aria-invalid");
    newsletterMsg.textContent = "You are subscribed. Welcome to Flona!";
    newsletterMsg.className = "newsletter-msg success";
    showToast("Newsletter subscription confirmed.");
  });

  newsletterEmail.addEventListener("input", function () {
    newsletterMsg.textContent = "";
    newsletterMsg.className = "newsletter-msg";
    newsletterEmail.removeAttribute("aria-invalid");
  });

  function showToast(message, type) {
    toast.textContent = message;
    toast.className = "toast show" + (type ? " " + type : "");
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("show");
    }, 2800);
  }

  function init() {
    yearEl.textContent = String(new Date().getFullYear());
    setupReveal();

    var heroVideo = document.querySelector(".hero video");
    if (heroVideo && prefersReducedMotion) {
      heroVideo.pause();
    }

    renderProducts();
    renderCart();
    if (activePromo) {
      setPromoMessage("Code " + activePromo + " applied: " + Math.round(PROMO_CODES[activePromo] * 100) + "% off.",
        "success");
    }
    renderReviews();
    renderOrders();
    setRating(5);
    updatePaymentFields();
    updateBadges();
    updateActiveNav();
    onScroll();
  }

  init();
})();
