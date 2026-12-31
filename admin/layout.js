/* Administration overview and navigation presentation. */
const renderAdminPageBeforeLayout=renderAdminPage;
renderAdminPage=function(){
  renderAdminPageBeforeLayout();
  const body=$("adminContent");
  if(!body)return;
  if(adminTab==="settings"){
    Array.from(body.querySelectorAll(".admin-panel")).find(panel=>panel.querySelector("h2")?.textContent==="أمان دخول الإدارة")?.remove();
  }
  if(adminTab==="products"){
    const form=$("productForm"),panel=form?.closest(".admin-panel");
    if(panel){
      const details=document.createElement("details");
      details.className="admin-form-disclosure";details.open=!!editingProduct;
      const summary=document.createElement("summary");
      summary.textContent=editingProduct?"تعديل بيانات المنتج":"+ إضافة منتج جديد";
      panel.before(details);details.append(summary,panel);
      const heading=panel.querySelector(".panel-heading");if(heading)heading.hidden=true;
    }
  }
  if(["orders","reserved","history","delivered"].includes(adminTab)){
    const search=body.querySelector('input[type="search"]'),rows=body.querySelectorAll(".admin-list > .admin-row");
    if(search&&rows.length){
      const status=document.createElement("p");status.className="admin-search-status";status.hidden=true;status.setAttribute("role","status");
      search.closest(".admin-panel")?.append(status);
      search.addEventListener("input",()=>{
        const q=normalize(search.value),count=Array.from(rows).filter(row=>!normalize(row.textContent).includes(q)?false:true).length;
        status.hidden=!q;status.textContent=count?"نتائج البحث: "+count:"لا توجد طلبات مطابقة.";
      });
    }
  }
  if(adminTab==="home"){
    const intro=Array.from(body.querySelectorAll(".admin-panel")).find(p=>p.querySelector("h2")?.textContent==="إدارة المتجر من مكان واحد");
    if(intro)intro.remove();
    const tasks=document.createElement("section");
    tasks.className="admin-panel admin-start-panel";
    tasks.innerHTML='<div class="panel-heading"><div><span class="eyebrow">الوصول السريع</span><h2>مهام المتجر</h2></div></div><div class="admin-task-grid">'+
      [["orders","الطلبات الجديدة","استلام الطلبات ومتابعة تجهيزها"],["products","المنتجات","إضافة الأصناف وتحديث بياناتها"],["history","متابعة الطلبات","عرض الطلبات الجاري تجهيزها وشحنها"],["invoices","الفواتير والحسابات","متابعة حسابات العملاء"],["offers","العروض","إدارة الأسعار والعروض"],["settings","إعدادات المتجر","الشحن والتواصل والصوت"]].map(([id,title,desc])=>'<button type="button" class="admin-task" data-go-tab="'+id+'"><strong>'+title+'</strong><small>'+desc+'</small><span aria-hidden="true">←</span></button>').join("")+'</div>';
    body.insertBefore(tasks,body.querySelector(".admin-panel"));
  }
};
document.addEventListener("DOMContentLoaded",()=>{
  const toggle=$("adminMenuToggle"),sidebar=document.querySelector(".admin-sidebar");
  if(!toggle||!sidebar)return;
  const close=()=>{sidebar.classList.remove("admin-menu-open");toggle.setAttribute("aria-expanded","false");};
  toggle.addEventListener("click",()=>{
    const open=sidebar.classList.toggle("admin-menu-open");
    toggle.setAttribute("aria-expanded",String(open));
  });
  document.addEventListener("click",e=>{
    if(!sidebar.contains(e.target)||e.target.closest("[data-admin-tab],[data-go-tab]"))close();
  },true);
  document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
  window.addEventListener("resize",()=>{if(innerWidth>900)close();});
});
