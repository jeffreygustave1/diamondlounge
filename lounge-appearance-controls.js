(() => {
  const api=window.DiamondAppearance;
  if(!api)return;
  const load=()=>document.querySelectorAll("[data-lounge-appearance]").forEach(select=>{select.value=api.get();});
  document.querySelectorAll("[data-lounge-appearance]").forEach(select=>select.addEventListener("change",()=>{api.set(select.value);load();}));
  window.addEventListener("diamondappearancechange",load);
  document.addEventListener("diamondappearancechange",load);
  load();
})();