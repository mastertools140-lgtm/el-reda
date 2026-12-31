/* Store and administration display controls. */
document.addEventListener("DOMContentLoaded",()=>{
  document.querySelectorAll("[data-strip-controls]").forEach(controls=>{
    const strip=$(controls.dataset.stripControls);
    if(!strip)return;
    controls.addEventListener("click",e=>{
      const button=e.target.closest("[data-direction]");
      if(button)strip.scrollBy({left:-Number(button.dataset.direction)*Math.max(180,strip.clientWidth*.7),behavior:"smooth"});
    });
    strip.addEventListener("keydown",e=>{
      if(e.target!==strip||!["ArrowLeft","ArrowRight"].includes(e.key))return;
      e.preventDefault();
      strip.scrollBy({left:e.key==="ArrowLeft"?-180:180,behavior:"smooth"});
    });
    let drag=null,wasDragged=false;
    strip.addEventListener("pointerdown",e=>{
      wasDragged=false;
      if(e.pointerType==="mouse"&&e.button===0)drag={x:e.clientX,left:strip.scrollLeft};
    });
    window.addEventListener("pointermove",e=>{
      if(!drag)return;
      const dx=e.clientX-drag.x;
      if(Math.abs(dx)>6){wasDragged=true;strip.scrollLeft=drag.left-dx;strip.classList.add("is-dragging");}
    });
    const finish=()=>{drag=null;strip.classList.remove("is-dragging");};
    window.addEventListener("pointerup",finish);
    window.addEventListener("pointercancel",finish);
    strip.addEventListener("click",e=>{if(wasDragged){e.preventDefault();e.stopImmediatePropagation();wasDragged=false;}},true);
    strip.addEventListener("dragstart",e=>e.preventDefault());
  });
});
window.addEventListener("storage",e=>{
  if(e.key===KEYS.settings){
    settings=Object.assign({},DEFAULTS,read(KEYS.settings,settings));
    if($("buyerGovernorate"))renderCart();
  }
});
const customerCardWithBaseUI=customerAdminCardHTML;
customerAdminCardHTML=function(c){
  const profile=read(KEYS.customer,{})||{};
  if(c.phone&&digits(c.phone)===digits(profile.phone)&&profile.avatar){
    c={...c,account:{...(c.account||{}),avatar:profile.avatar}};
  }
  return customerCardWithBaseUI(c);
};
const renderAdminPageWithBaseUI=renderAdminPage;
function storeBrandEntries(){
  const configured=Array.isArray(settings.brands)?settings.brands:[];
  const hidden=new Set(settings.hiddenBrands||[]);
  const result=configured.map(b=>({...b}));
  products.filter(p=>!p.deleted).forEach(p=>{
    const name=String(p.brand||p.manufacturer||productBrand(p)||"").trim();
    if(name&&!hidden.has(name)&&!result.some(b=>normalize(b.name)===normalize(name)))result.push({name,image:""});
  });
  return result;
}
function renderBrandManager(body){
  const panel=document.createElement("section");
  panel.className="admin-panel";
  body.prepend(panel);
  let editing="";
  const draw=()=>{
    const entries=storeBrandEntries(),current=entries.find(b=>b.name===editing);
    panel.innerHTML='<h2>إدارة الماركات</h2><form class="settings-grid"><label>اسم الماركة<input name="name" required value="'+esc(current?.name||"")+'"></label><label>صورة الماركة<input name="image" type="file" accept="image/*"></label><div class="admin-actions span-all"><button class="button button-primary" type="submit">'+(current?"حفظ التعديل":"إضافة ماركة")+'</button>'+(current?'<button type="button" class="button button-outline" data-brand-cancel>إلغاء</button>':"")+'</div></form><div class="admin-list">'+entries.map(b=>'<article class="admin-row"><div class="customer-admin-summary">'+(b.image?'<img class="admin-thumb" src="'+esc(b.image)+'" alt="">':"")+'<strong>'+esc(b.name)+'</strong></div><div class="admin-actions"><button type="button" class="button button-outline" data-brand-edit="'+esc(b.name)+'">تعديل</button><button type="button" class="button button-danger" data-brand-delete="'+esc(b.name)+'">إزالة</button></div></article>').join("")+'</div>';
    panel.querySelector("form").addEventListener("submit",async e=>{
      e.preventDefault();
      const form=e.currentTarget,name=form.elements.name.value.trim(),file=form.elements.image.files[0];
      if(!name)return;
      if(entries.some(b=>b.name!==editing&&normalize(b.name)===normalize(name))){toast("الماركة موجودة بالفعل");return;}
      let image=current?.image||"";
      if(file){try{const media=await filesToMedia([file]);if(!media[0])return;image=media[0].src;}catch(_){toast("تعذر قراءة الصورة");return;}}
      const old=editing;
      settings.brands=entries.filter(b=>b.name!==old&&b.name!==name).concat({name,image});
      settings.hiddenBrands=(settings.hiddenBrands||[]).filter(n=>n!==name);
      if(old&&old!==name){
        settings.hiddenBrands.push(old);
        products.forEach(p=>{if(String(p.brand||p.manufacturer||productBrand(p)||"").trim()===old)p.brand=name;});
        write(KEYS.products,products);
      }
      write(KEYS.settings,settings);editing="";draw();
      if($("productsGrid"))renderStore();
      toast("تم حفظ الماركة");
    });
  };
  panel.addEventListener("click",e=>{
    const edit=e.target.closest("[data-brand-edit]"),del=e.target.closest("[data-brand-delete]");
    if(edit){editing=edit.dataset.brandEdit;draw();}
    else if(e.target.closest("[data-brand-cancel]")){editing="";draw();}
    else if(del){
      const name=del.dataset.brandDelete;
      if(!confirm("إزالة الماركة من العرض؟ ستبقى المنتجات محفوظة."))return;
      settings.brands=storeBrandEntries().filter(b=>b.name!==name);
      settings.hiddenBrands=[...new Set([...(settings.hiddenBrands||[]),name])];
      write(KEYS.settings,settings);editing="";draw();
      if($("productsGrid"))renderStore();
    }
  });
  draw();
}
renderAdminPage=function(){
  renderAdminPageWithBaseUI();
  const body=$("adminContent");
  if(!body)return;
  if(adminTab==="settings"){
    const heroList=$("heroSlideAdminList");
    if(heroList)heroList.closest(".admin-panel")?.remove();
    const section=document.createElement("section");
    section.className="admin-panel";
    section.innerHTML='<h2>سعر الشحن حسب المحافظة</h2><form id="shippingRatesForm" class="settings-grid"><label>المحافظة<select name="governorate">'+
      GOVERNORATES.map(g=>'<option value="'+esc(g)+'">'+esc(g)+'</option>').join("")+
      '</select></label><label>سعر الشحن بالجنيه<input name="rate" type="number" min="0" step="0.01" required></label>'+
      '<div class="admin-actions span-all"><button class="button button-primary" type="submit">حفظ أسعار الشحن</button></div></form>';
    body.prepend(section);
    const form=section.querySelector("form");
    const showRate=()=>{form.elements.rate.value=shippingFor(form.elements.governorate.value);};
    showRate();
    form.elements.governorate.addEventListener("change",showRate);
    form.querySelector("button").textContent="حفظ سعر الشحن";
    form.addEventListener("submit",e=>{
      e.preventDefault();
      const gov=form.elements.governorate.value,rate=Number(form.elements.rate.value);
      if(!GOVERNORATES.includes(gov)||!Number.isFinite(rate)||rate<0)return;
      settings.shipping={...(settings.shipping||{}),[gov]:rate};
      write(KEYS.settings,settings);
      if($("buyerGovernorate"))renderCart();
      toast("تم حفظ سعر الشحن لمحافظة "+gov);
    });
  }
  if(adminTab==="categories"){
    renderBrandManager(body);
    if(!Array.isArray(settings.heroSlides))settings.heroSlides=defaultHeroSlides.map(s=>({...s}));
    const preview=document.createElement("section");
    preview.className="admin-panel";
    preview.innerHTML='<div class="panel-heading"><h2>صور الواجهة المتحركة</h2><button type="button" class="button button-primary" id="addHeroSlide">إضافة شريحة</button></div><div class="admin-list" id="heroSlideAdminList">'+renderHeroAdminRows()+'</div>';
    body.prepend(preview);
  }
  if(adminTab==="products"){
    const form=$("productForm");
    if(form&&!form.elements.brand){
      const label=document.createElement("label");
      label.innerHTML='الماركة<select name="brand"><option value="">بدون ماركة محددة</option>'+storeBrandEntries().map(b=>'<option value="'+esc(b.name)+'">'+esc(b.name)+'</option>').join("")+'</select>';
      form.prepend(label);
      const p=products.find(x=>x.id===editingProduct);
      if(p)form.elements.brand.value=p.brand||p.manufacturer||productBrand(p)||"";
    }
  }
  if(["orders","reserved","history","delivered"].includes(adminTab)){
    const panel=document.createElement("section");
    panel.className="admin-panel";
    panel.innerHTML='<label>البحث في الطلبات<input type="search" placeholder="رقم الطلب أو اسم العميل أو الهاتف"></label>';
    body.prepend(panel);
    panel.querySelector("input").addEventListener("input",e=>{
      const q=normalize(e.target.value);
      body.querySelectorAll(".admin-list > .admin-row").forEach(row=>row.hidden=!!q&&!normalize(row.textContent).includes(q));
    });
  }
  if(adminTab==="offers"){
    const search=$("offerProductSearch"),select=$("offerProductSelect");
    if(search&&select){
      const update=()=>{
        const q=normalize(search.value);
        const found=q?liveProducts().filter(p=>p.price!=null&&normalize((p.name||"")+" "+(p.code||"")).includes(q)):[];
        select.innerHTML='<option value="">'+(q?"اختر المنتج":"ابحث عن منتج أولًا")+'</option>'+found.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' · '+esc(p.code)+'</option>').join("");
      };
      update();
      search.addEventListener("input",e=>{e.stopPropagation();update();});
    }
  }
};
