document.addEventListener("DOMContentLoaded",()=>{
  const nav=document.querySelector(".shop-navigation");
  if(!nav)return;
  const toggle=nav.querySelector(".shop-menu-toggle");
  const closeMenu=()=>{nav.classList.remove("menu-open");toggle?.setAttribute("aria-expanded","false");};
  toggle?.addEventListener("click",()=>{const open=nav.classList.toggle("menu-open");toggle.setAttribute("aria-expanded",String(open));});
  document.addEventListener("click",e=>{if(!nav.contains(e.target)||e.target.closest("a"))closeMenu();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu();});
  window.addEventListener("resize",()=>{if(innerWidth>700)closeMenu();});
  const onStore=!!document.getElementById("storeView");
  const current=location.pathname.includes("/games/")?"games":location.pathname.includes("/offers/")?"offers":"home";
  const mark=key=>nav.querySelectorAll("[data-shop-nav]").forEach(a=>{
    const active=a.dataset.shopNav===key;
    a.classList.toggle("is-current",active);
    if(active)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
  });
  const route=()=>{
    if(!onStore){mark(current);return;}
    const key=location.hash.slice(1)||"home";
    const overlays={cart:"cartOverlay",favorites:"wishlistOverlay",orders:"ordersOverlay",profile:"ordersOverlay"};
    const target=overlays[key];
    document.querySelectorAll(".overlay:not([hidden])").forEach(el=>{if(el.id!==target)closeOverlay(el.id);});
    if(target){
      if(key==="cart")renderCart();
      if(key==="favorites")renderWishlist();
      if(key==="orders"||key==="profile")renderCustomerOrders();
      openOverlay(target);
      if(key==="profile"){showProfileView();document.querySelector(".customer-profile-card")?.scrollIntoView({block:"nearest"});}
    }else if(key==="categories"){
      document.querySelector(".category-section")?.scrollIntoView({behavior:"smooth"});
    }
    mark(["categories","cart","favorites","orders","profile"].includes(key)?key:"home");
  };
  nav.addEventListener("click",e=>{
    const link=e.target.closest("[data-shop-nav]");
    if(!link||!onStore||["games","offers"].includes(link.dataset.shopNav))return;
    e.preventDefault();
    document.querySelectorAll(".overlay:not([hidden])").forEach(el=>closeOverlay(el.id));
    const key=link.dataset.shopNav;
    if(key==="home"||key==="categories"){
      const search=document.getElementById("searchInput");
      if(search){search.value="";document.getElementById("clearSearch").hidden=true;}
      activeCategory="";productLinkCode="";offerMode=false;renderStore();
    }
    history.pushState(null,"","#"+key);
    if(key==="home")window.scrollTo({top:0,behavior:"smooth"});
    route();
  });
  window.addEventListener("hashchange",route);
  window.addEventListener("popstate",route);
  if(onStore&&location.hash==="#profile")route();
  else if(onStore)mark(["categories","cart","favorites","orders"].includes(location.hash.slice(1))?location.hash.slice(1):"home");
  else mark(current);
  document.addEventListener("click",e=>{
    const close=e.target.closest("[data-close]");
    if(close&&onStore&&["#cart","#favorites","#orders","#profile"].includes(location.hash)){
      history.replaceState(null,"",location.pathname+location.search);
      mark("home");
    }
  });
});
document.addEventListener("DOMContentLoaded",()=>{
  const header=document.querySelector(".site-header"),nav=document.querySelector(".shop-navigation");
  if(!header||!nav)return;
  const update=()=>document.documentElement.style.setProperty("--shop-header-height",header.getBoundingClientRect().height+"px");
  update();
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(update).observe(header);
});
