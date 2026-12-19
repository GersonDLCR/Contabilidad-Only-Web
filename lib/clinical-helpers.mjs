export const carePurpose="Atención clínica";
export const clinicalKinds=["rx","clinical"];
export const weekDays=["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"];
export const fileLimit=512*1024;
export const clock=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value))?Number(value.slice(0,2))*60+Number(value.slice(3,5)):NaN;
export const asClock=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
export const weekday=day=>((new Date(day+"T00:00:00Z").getUTCDay()+6)%7)+1;
export const intersects=(a,b,c,d)=>a<d&&c<b;
export const clinicalTemplates=[
 {Nombre:"Control de seguimiento",Motivo:"Control de seguimiento",Antecedentes:"",Hallazgos:"",Evaluación:"",Plan:""},
 {Nombre:"Primera evaluación",Motivo:"Primera evaluación visual",Antecedentes:"",Hallazgos:"",Evaluación:"",Plan:""},
 {Nombre:"Evaluación por molestias",Motivo:"Molestias visuales referidas",Antecedentes:"",Hallazgos:"",Evaluación:"",Plan:""},
];
