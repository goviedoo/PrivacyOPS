-- CreateTable
CREATE TABLE `CatalogoFinalidad` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(191) NOT NULL,
    `baseSugerida` TEXT NOT NULL,
    `admiteExcepcionSensible` BOOLEAN NOT NULL,
    `plazoSugerido` TEXT NOT NULL,
    `nota` TEXT NULL,

    UNIQUE INDEX `CatalogoFinalidad_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CatalogoCategoriaDato` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(191) NOT NULL,
    `tipo` ENUM('PERSONAL', 'ESPECIAL', 'SENSIBLE') NOT NULL,
    `ejemplos` TEXT NULL,

    UNIQUE INDEX `CatalogoCategoriaDato_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CatalogoCategoriaTitular` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(191) NOT NULL,
    `vulnerable` BOOLEAN NOT NULL,

    UNIQUE INDEX `CatalogoCategoriaTitular_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Rat` (
    `id` VARCHAR(20) NOT NULL,
    `estadoRegistro` ENUM('BORRADOR', 'EN_REVISION', 'APROBADO', 'DESACTIVADO') NOT NULL DEFAULT 'BORRADOR',
    `estadoActividad` ENUM('ACTIVA', 'EN_DISENO', 'SUSPENDIDA', 'FINALIZADA', 'DADA_DE_BAJA') NOT NULL DEFAULT 'ACTIVA',
    `proceso` TEXT NOT NULL,
    `subproceso` TEXT NULL,
    `actividad` TEXT NOT NULL,
    `descripcion` TEXT NOT NULL,
    `areaPropietaria` TEXT NOT NULL,
    `responsableFila` TEXT NULL,
    `finalidadId` INTEGER NOT NULL,
    `finalidadEspecifica` TEXT NULL,
    `baseLicitudConfirmada` ENUM('CONSENTIMIENTO', 'OBLIGACION_LEGAL', 'OBLIGACIONES_ECONOMICAS', 'CONTRATO_PRECONTRACTUAL', 'INTERES_LEGITIMO', 'EJERCICIO_DERECHOS', 'CONSENTIMIENTO_SENSIBLE', 'EXCEPCION_SENSIBLE', 'NNA_REPRESENTANTE', 'OTRA_FUENTE_LEGAL', 'PENDIENTE') NULL,
    `fundamentoLicitud` TEXT NULL,
    `evidenciaLicitud` TEXT NULL,
    `estadoInfoLicitud` ENUM('INFORMADO', 'NORMALIZADO', 'PROPUESTO', 'VALIDADO_CON_EVIDENCIA', 'PENDIENTE') NOT NULL DEFAULT 'PENDIENTE',
    `categoriaTitularId` INTEGER NOT NULL,
    `categoriaDatoMaxId` INTEGER NOT NULL,
    `categoriasDatosDetalle` TEXT NULL,
    `origenDatos` ENUM('TITULAR', 'TERCEROS', 'PUBLICO', 'INTERNO', 'OTRO') NOT NULL,
    `mecanismoObtencion` TEXT NULL,
    `operaciones` TEXT NULL,
    `sistemas` TEXT NULL,
    `decisionesAutomatizadas` ENUM('SI', 'NO', 'PENDIENTE') NOT NULL DEFAULT 'PENDIENTE',
    `granEscala` ENUM('SI', 'NO', 'PENDIENTE') NOT NULL DEFAULT 'PENDIENTE',
    `usaIA` ENUM('SI', 'NO', 'PENDIENTE') NOT NULL DEFAULT 'PENDIENTE',
    `intervienenTerceros` ENUM('SI', 'NO', 'PENDIENTE') NOT NULL DEFAULT 'PENDIENTE',
    `transferenciaInternacional` ENUM('SI', 'NO', 'PENDIENTE') NOT NULL DEFAULT 'PENDIENTE',
    `encargadosDetalle` TEXT NULL,
    `paisesDestino` TEXT NULL,
    `mecanismoTransferencia` ENUM('PAIS_NIVEL_ADECUADO', 'GARANTIAS_CLAUSULAS', 'NORMAS_CORPORATIVAS', 'CONSENTIMIENTO_EXCEPCION', 'NO_APLICA', 'PENDIENTE') NULL,
    `plazoConservacionConfirmado` TEXT NULL,
    `fundamentoPlazo` TEXT NULL,
    `medidasSeguridad` TEXT NULL,
    `evidenciaSeguridad` TEXT NULL,
    `medioInformacion` ENUM('AVISO_WEB', 'CLAUSULA_CONTRACTUAL', 'FORMULARIO', 'CARTEL_FISICO', 'OTRO', 'PENDIENTE') NOT NULL,
    `referenciaAviso` TEXT NULL,
    `canalDerechos` TEXT NULL,
    `referenciaEipd` TEXT NULL,
    `fechaUltimaRevision` DATE NULL,
    `validadoPorCargo` TEXT NULL,
    `observaciones` TEXT NULL,
    `motivoDesactivacion` TEXT NULL,
    `motivoRetornoBorrador` TEXT NULL,
    `desactivadoAt` DATETIME(3) NULL,
    `desactivadoPorId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Rat_estadoRegistro_idx`(`estadoRegistro`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Tercero` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ratId` VARCHAR(20) NOT NULL,
    `rol` ENUM('ENCARGADO', 'DESTINATARIO', 'CORRESPONSABLE') NOT NULL,
    `nombre` TEXT NOT NULL,
    `funcion` TEXT NULL,
    `paisDestino` TEXT NULL,
    `mecanismoTransferencia` ENUM('PAIS_NIVEL_ADECUADO', 'GARANTIAS_CLAUSULAS', 'NORMAS_CORPORATIVAS', 'CONSENTIMIENTO_EXCEPCION', 'NO_APLICA', 'PENDIENTE') NULL,
    `contrato` ENUM('FIRMADO', 'EN_NEGOCIACION', 'NO_EXISTE', 'NO_APLICA', 'PENDIENTE') NULL,

    INDEX `Tercero_ratId_idx`(`ratId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Usuario` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `rol` ENUM('ADMIN', 'AUDITOR') NOT NULL,

    UNIQUE INDEX `Usuario_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Regla` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clave` VARCHAR(191) NOT NULL,
    `valor` DOUBLE NOT NULL,

    UNIQUE INDEX `Regla_clave_key`(`clave`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `usuarioId` INTEGER NULL,
    `accion` VARCHAR(191) NOT NULL,
    `entidad` VARCHAR(191) NOT NULL,
    `entidadId` VARCHAR(20) NOT NULL,
    `detalle` TEXT NOT NULL,
    `estadoAnterior` ENUM('BORRADOR', 'EN_REVISION', 'APROBADO', 'DESACTIVADO') NULL,
    `estadoNuevo` ENUM('BORRADOR', 'EN_REVISION', 'APROBADO', 'DESACTIVADO') NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuditLog_entidad_entidadId_idx`(`entidad`, `entidadId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CambioEstado` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ratId` VARCHAR(20) NOT NULL,
    `de` ENUM('BORRADOR', 'EN_REVISION', 'APROBADO', 'DESACTIVADO') NOT NULL,
    `a` ENUM('BORRADOR', 'EN_REVISION', 'APROBADO', 'DESACTIVADO') NOT NULL,
    `motivo` TEXT NULL,
    `usuarioId` INTEGER NOT NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CambioEstado_ratId_idx`(`ratId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Rat` ADD CONSTRAINT `Rat_finalidadId_fkey` FOREIGN KEY (`finalidadId`) REFERENCES `CatalogoFinalidad`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Rat` ADD CONSTRAINT `Rat_categoriaTitularId_fkey` FOREIGN KEY (`categoriaTitularId`) REFERENCES `CatalogoCategoriaTitular`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Rat` ADD CONSTRAINT `Rat_categoriaDatoMaxId_fkey` FOREIGN KEY (`categoriaDatoMaxId`) REFERENCES `CatalogoCategoriaDato`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Rat` ADD CONSTRAINT `Rat_desactivadoPorId_fkey` FOREIGN KEY (`desactivadoPorId`) REFERENCES `Usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Tercero` ADD CONSTRAINT `Tercero_ratId_fkey` FOREIGN KEY (`ratId`) REFERENCES `Rat`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AuditLog` ADD CONSTRAINT `AuditLog_usuarioId_fkey` FOREIGN KEY (`usuarioId`) REFERENCES `Usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CambioEstado` ADD CONSTRAINT `CambioEstado_ratId_fkey` FOREIGN KEY (`ratId`) REFERENCES `Rat`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CambioEstado` ADD CONSTRAINT `CambioEstado_usuarioId_fkey` FOREIGN KEY (`usuarioId`) REFERENCES `Usuario`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
