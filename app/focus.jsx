import { useEffect } from "react";

// Keep keyboard focus in the active dialog or narrow-screen menu.
export function useFocusBoundary(active,selector,initial) {
  useEffect(()=>{
    if(!active) return;
    const region=document.querySelector(selector);
    if(!region) return;
    const previous=document.activeElement;
    const targets=()=>Array.from(region.querySelectorAll("input,select,button,textarea,a[href],summary,[tabindex]"))
      .filter(n=>!n.disabled && n.tabIndex>=0 && !n.closest("[inert]") && n.getClientRects().length);
    const focus=()=> (region.querySelector(initial)||targets()[0]||region).focus();
    focus();
    const trap=e=>{
      if(e.key!=="Tab")return;
      const list=targets(), current=document.activeElement;
      if(!list.length){e.preventDefault();region.focus();return;}
      if(!list.includes(current)||(e.shiftKey&&current===list[0])||(!e.shiftKey&&current===list.at(-1))){
        e.preventDefault();
        (e.shiftKey?list.at(-1):list[0]).focus();
      }
    };
    region.addEventListener("keydown",trap);
    const outside=e=>{if(!region.contains(e.target))focus();};
    document.addEventListener("focusin",outside);
    return ()=>{
      region.removeEventListener("keydown",trap);
      document.removeEventListener("focusin",outside);
      if(previous?.isConnected && previous.getClientRects().length) previous.focus();
    };
  },[active,selector,initial]);
}
