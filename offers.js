const OFFERS_DEFAULTS={products:"el_reda_products",offers:"el_reda_offers"};
const offerRead=(key,fallback)=>{try{const value=localStorage.getItem(key);return value==null?fallback:JSON.parse(value)}catch(_){return fallback}};
const offerEsc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const offerAsset=path=>{try{return /^(data:|https?:|blob:|\/)/i.test(String(path||""))?path:new URL(path,new URL("../",location.href)).href}catch(_){return path}};
const offerMoney=value=>new Intl.NumberFormat("ar-EG",{style:"currency",currency:"EGP",maximumFractionDigits:2}).format(Number(value)||0);
const offerNormalize=value=>String(value||"").toLowerCase().replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/[\u064B-\u065F\u0670]/g,"").trim();
document.addEventListener("DOMContentLoaded",()=>{
  const grid=document.getElementById("offersGrid"),search=document.getElementById("publicOfferSearch"),year=document.getElementById("yearNow");
  if(year)year.textContent=new Date().getFullYear();
  if(!grid)return;
  const draw=()=>{
    const products=offerRead(OFFERS_DEFAULTS.products,[]),offers=offerRead(OFFERS_DEFAULTS.offers,[]),now=Date.now(),q=offerNormalize(search?.value);
    const active=(Array.isArray(offers)?offers:[]).filter(o=>o&&Number(o.startsAt||0)<=now&&Number(o.endsAt)>now)
      .map(o=>({offer:o,product:(Array.isArray(products)?products:[]).find(p=>p&&p.id===o.productId&&!p.deleted)}))
      .filter(x=>x.product&&offerNormalize([x.product.name,x.product.code,x.product.category].join(" ")).includes(q));
    grid.innerHTML=active.length?active.map(({offer,product})=>{
      const media=Array.isArray(product.media)?product.media.find(m=>m&&m.type!=="video"&&m.src):null,src=media?.src||product.image||"";
      return '<article class="product-card"><div class="product-media">'+(src?'<img src="'+offerEsc(offerAsset(src))+'" alt="'+offerEsc(product.name)+'" loading="lazy">':'<span class="product-fallback">⚙</span>')+'<span class="badge badge-offer">عرض محدود</span></div><div class="product-body"><span class="product-code">'+offerEsc(product.code||"")+'</span><h2>'+offerEsc(product.name)+'</h2><div class="price-row"><del class="price-old">'+offerMoney(product.price)+'</del><strong class="price-now">'+offerMoney(offer.price)+'</strong></div><p class="offer-expiry">ينتهي '+new Date(Number(offer.endsAt)).toLocaleString("ar-EG")+'</p><a class="button button-primary" href="../index.html?product='+encodeURIComponent(product.code||product.id)+'">عرض المنتج</a></div></article>';
    }).join(""):'<div class="empty-state offers-empty"><strong>'+(q?'لا توجد عروض مطابقة للبحث':'لا توجد عروض نشطة الآن')+'</strong>'+(q?'جرّب اسمًا أو كودًا آخر.':'ارجع لاحقًا أو تصفح منتجات المتجر.')+'<p><a class="button button-outline" href="../index.html#home">تصفح المتجر</a></p></div>';
  };
  draw();
  search?.addEventListener("input",draw);
  window.addEventListener("storage",draw);
  window.addEventListener("focus",draw);
});
