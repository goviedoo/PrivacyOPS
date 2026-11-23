# Pendientes ARCO+

Puntos de la v2 (`Historias_Usuario_PrivacyOps_MVP_v2.md`) que no están implementados todavía.

## 1. Correo al titular al responder o rechazar (HU-11, criterio 5)

**Requisito:** al aceptar (Respondida) o rechazar una solicitud, se envía una notificación por correo al titular con la decisión y su fundamento.

**Estado actual:** no existe envío de correo en el proyecto. El cambio de estado se registra en auditoría, pero el titular no recibe nada.

**Pendiente:**
- Elegir el proveedor de correo (pendiente; el modo simulación fue retirado del alcance).
- Plantilla del correo de decisión (la plantilla de acuse de HU-07 es decisión pendiente en la v2).
- Registrar el envío con estado (pendiente, enviado, fallido), intentos y error, igual que el acuse.
- Qué pasa si el envío falla: la solicitud no debe revertirse, pero el Operativo necesita una alerta.

**Relacionado:** acuse de recibo al crear la solicitud (HU-07) y reenvío (HU-08), que comparten la misma infraestructura.

## 2. Reabrir una solicitud cerrada (HU-13, criterio 5)

**Requisito:** una solicitud Cerrada puede reabrirse solo con justificación registrada y auditoría; el estado vuelve a **En revisión**.

**Estado actual:** CERRADA es terminal en `src/modules/arco/estados.ts` (`CERRADA: []`). No hay transición de reapertura.

**Pendiente:**
- Agregar la transición CERRADA → EN_PROCESO, con justificativo obligatorio.
- Decidir si la reapertura vuelve a tomar la solicitud o exige tomarla después (la toma exclusiva sigue vigente).
- Auditar la reapertura con el motivo, como ya se hace con el resto de transiciones.
- Mostrar en el detalle que la solicitud fue reabierta (el historial de estados ya lo registra).
