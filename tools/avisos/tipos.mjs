/* Tipo y causa de un aviso de Renfe a partir de su texto. El feed no trae cause, effect ni severity: es una lectura por reglas,
   sin IA, revisable y con «Otros» cuando ninguna regla encaja. El texto puede venir en castellano, catalán o euskera.

   Tipo: qué le pasa al viajero (una sola categoría; la primera regla que encaja, en este orden).
   Causa: por qué, solo cuando el texto lo dice (puede quedar vacía). Así «accidente» no depende del tipo: una persona en la vía
   interrumpe la circulación (tipo) y es un arrollamiento o intrusión (causa). */

export const TIPOS=[
  // Huelgas antes que nada: «desconvocada la huelga» no es una obra ni una incidencia.
  ['huelga','Huelga y servicios mínimos',/huelga|vaga\b|greba|servicios m[ií]nimos/i],
  // Avisos de vuelta a la normalidad: tienen su propio tipo para no contarlos como una incidencia más.
  ['restablecido','Servicio restablecido',/^\s*(?:#\S+\s*)?(?:actualizaci[oó]n\.?\s*)?(?:subsanad|retirado el tren|circulaci[oó]n normalizada|se restablece|restablecid|normalizad)|una vez resuelta/i],
  ['accesibilidad','Accesibilidad (ascensores, escaleras, PMR)',/ascensor|ascesor|escaleras? mec|igogailu|eskailera|\bPMR\b|movilidad reducida|accesib|inaccesib|plataforma de la estaci/i],
  // Un tren concreto con su hora o su número.
  ['tren','Retraso o supresión de un tren',/\btren\b[^.]{0,60}\b(?:con salida|salida prevista|con origen)|\btren\s+\d{4,5}\b|no presta servicio|suprimid|no circular[aá]n?\b|hoy no circula/i],
  // Obras antes que interrupción: un corte programado por obras es una obra aunque diga «interrumpida».
  ['obras','Obras y servicio alternativo',/\bobras?\b|trabajos|reforma|lanak|autob[uú]s|por carretera|plan alternativo|servicio alternativo|se realiza mediante/i],
  ['interrupcion','Circulación interrumpida o suspendida',/interrump|interrupci|suspendid|sin servicio|\bcortad[ao]s?\b|eten\b/i],
  ['incidencia','Incidencia técnica o demoras',/incidencia|aver[ií]a|averiad|matxura|demora|retras|detenciones|temporal\b/i],
  ['horarios','Horarios y servicios especiales',/horario|ordutegi|servicios? especiales|frecuencias|t[ií]tulos de viaje|refuerz/i]
];
export const OTROS=['otros','Información y otros'];

export const CAUSAS=[
  ['persona','Persona en la vía o arrollamiento',/persona[s]? (?:ajena[s]? )?en (?:la )?(?:zona de )?v[ií]as?|arrollamiento|atropell|arrollad/i],
  ['descarrilamiento','Descarrilamiento',/descarril|salido de la v[ií]a/i],
  ['vandalismo','Robo de cable o vandalismo',/robo de cable|robo de material|vandal|sabotaje/i],
  ['meteorologia','Meteorología',/\btemporal\b|lluvia|nieve|nevada|inundaci|viento|tormenta|\bdana\b|incendio forestal/i],
  ['infraestructura','Avería en la infraestructura',/(?:aver[ií]a|incidencia)(?: t[eé]cnica)? en la infraestructura|catenaria|se[ñn]alizaci|desprendimiento|incidencia en la v[ií]a/i],
  ['material','Avería de un tren',/tren averiado|(?:aver[ií]a|incidencia)(?: t[eé]cnica)? en (?:un|el) tren|tren precedente|ejes de un tren/i],
  ['operativa','Causas operativas',/causas? operativas?|incidencia operativa|motivos operativos/i],
  ['obras','Obras programadas',/\bobras?\b|trabajos de (?:mejora|mantenimiento)|reforma/i]
];

const primero=(lista,texto)=>lista.find(([, ,re])=>re.test(texto));
export function clasificar(texto){
  const t=String(texto||'').replace(/\s+/g,' ');
  const [tipo,tipoLabel]=primero(TIPOS,t)||OTROS,c=primero(CAUSAS,t);
  return {tipo,tipoLabel,causa:c?.[0]||null,causaLabel:c?.[1]||null};
}
