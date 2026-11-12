-- 1) Agregar los valores nuevos conservando PENDIENTE (hay filas que lo usan)
ALTER TABLE `Rat` MODIFY `baseLicitudConfirmada` ENUM('CONSENTIMIENTO', 'OBLIGACION_LEGAL', 'OBLIGACIONES_ECONOMICAS', 'CONTRATO_PRECONTRACTUAL', 'INTERES_LEGITIMO', 'EJERCICIO_DERECHOS', 'CONSENTIMIENTO_SENSIBLE', 'EXCEPCION_SENSIBLE', 'NNA_REPRESENTANTE', 'OTRA_FUENTE_LEGAL', 'PENDIENTE_INFORMAR', 'PENDIENTE_VALIDAR', 'PENDIENTE') NULL;

-- 2) Migrar datos: PENDIENTE pasa a PENDIENTE_INFORMAR
UPDATE `Rat` SET `baseLicitudConfirmada` = 'PENDIENTE_INFORMAR' WHERE `baseLicitudConfirmada` = 'PENDIENTE';

-- 3) Enum final y columnas nuevas
ALTER TABLE `Rat` MODIFY `baseLicitudConfirmada` ENUM('CONSENTIMIENTO', 'OBLIGACION_LEGAL', 'OBLIGACIONES_ECONOMICAS', 'CONTRATO_PRECONTRACTUAL', 'INTERES_LEGITIMO', 'EJERCICIO_DERECHOS', 'CONSENTIMIENTO_SENSIBLE', 'EXCEPCION_SENSIBLE', 'NNA_REPRESENTANTE', 'OTRA_FUENTE_LEGAL', 'PENDIENTE_INFORMAR', 'PENDIENTE_VALIDAR') NULL,
    ADD COLUMN `baseRevisadaAt` DATETIME(3) NULL,
    ADD COLUMN `baseRevisadaPor` VARCHAR(120) NULL,
    ADD COLUMN `estadoBaseLicitud` ENUM('SUGERIDO', 'REVISADO') NOT NULL DEFAULT 'SUGERIDO';

-- CreateTable
CREATE TABLE `CatalogoFinalidadBase` (
    `finalidadId` INTEGER NOT NULL,
    `base` ENUM('CONSENTIMIENTO', 'OBLIGACION_LEGAL', 'OBLIGACIONES_ECONOMICAS', 'CONTRATO_PRECONTRACTUAL', 'INTERES_LEGITIMO', 'EJERCICIO_DERECHOS', 'CONSENTIMIENTO_SENSIBLE', 'EXCEPCION_SENSIBLE', 'NNA_REPRESENTANTE', 'OTRA_FUENTE_LEGAL', 'PENDIENTE_INFORMAR', 'PENDIENTE_VALIDAR') NOT NULL,
    `orden` INTEGER NOT NULL,

    UNIQUE INDEX `CatalogoFinalidadBase_finalidadId_orden_key`(`finalidadId`, `orden`),
    PRIMARY KEY (`finalidadId`, `base`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LicitudConsentimiento` (
    `ratId` VARCHAR(20) NOT NULL,
    `formaObtencion` TEXT NOT NULL,
    `fechaObtencion` DATETIME(3) NULL,
    `evidenciaRef` TEXT NOT NULL,
    `canalRevocacion` TEXT NULL,

    PRIMARY KEY (`ratId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LicitudInteresLegitimo` (
    `ratId` VARCHAR(20) NOT NULL,
    `interesInvocado` TEXT NOT NULL,
    `ponderacionRef` TEXT NOT NULL,
    `resultadoPonderacion` TEXT NOT NULL,
    `mecanismoOposicion` TEXT NULL,
    `fechaPonderacion` DATETIME(3) NULL,

    PRIMARY KEY (`ratId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LicitudContrato` (
    `ratId` VARCHAR(20) NOT NULL,
    `contratoRef` TEXT NOT NULL,
    `esPrecontractual` BOOLEAN NOT NULL DEFAULT false,

    PRIMARY KEY (`ratId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LicitudFuenteLegal` (
    `ratId` VARCHAR(20) NOT NULL,
    `tipoFuente` VARCHAR(60) NOT NULL,
    `normaRef` TEXT NOT NULL,

    PRIMARY KEY (`ratId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LicitudExcepcionSensible` (
    `ratId` VARCHAR(20) NOT NULL,
    `causalArt16` TEXT NOT NULL,
    `normaRef` TEXT NOT NULL,

    PRIMARY KEY (`ratId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LicitudNna` (
    `ratId` VARCHAR(20) NOT NULL,
    `consentiente` VARCHAR(120) NOT NULL,
    `verificacionEdadMetodo` TEXT NOT NULL,
    `evidenciaRef` TEXT NULL,

    PRIMARY KEY (`ratId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CatalogoFinalidadBase` ADD CONSTRAINT `CatalogoFinalidadBase_finalidadId_fkey` FOREIGN KEY (`finalidadId`) REFERENCES `CatalogoFinalidad`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LicitudConsentimiento` ADD CONSTRAINT `LicitudConsentimiento_ratId_fkey` FOREIGN KEY (`ratId`) REFERENCES `Rat`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LicitudInteresLegitimo` ADD CONSTRAINT `LicitudInteresLegitimo_ratId_fkey` FOREIGN KEY (`ratId`) REFERENCES `Rat`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LicitudContrato` ADD CONSTRAINT `LicitudContrato_ratId_fkey` FOREIGN KEY (`ratId`) REFERENCES `Rat`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LicitudFuenteLegal` ADD CONSTRAINT `LicitudFuenteLegal_ratId_fkey` FOREIGN KEY (`ratId`) REFERENCES `Rat`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LicitudExcepcionSensible` ADD CONSTRAINT `LicitudExcepcionSensible_ratId_fkey` FOREIGN KEY (`ratId`) REFERENCES `Rat`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LicitudNna` ADD CONSTRAINT `LicitudNna_ratId_fkey` FOREIGN KEY (`ratId`) REFERENCES `Rat`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
