(()=>{
 function anchor(){
  const logo=document.querySelector('body.nd-board-page :is(.portal-top,[data-game-header]) nardino-logo');
  if(!logo)return false;
  logo.classList.add('nd-portal-logo');
  document.body.append(logo);
  return true;
 }
 if(anchor())return;
 const observer=new MutationObserver(()=>{if(anchor())observer.disconnect()});
 observer.observe(document.body,{subtree:true,childList:true});
 setTimeout(()=>observer.disconnect(),7000);
})();
