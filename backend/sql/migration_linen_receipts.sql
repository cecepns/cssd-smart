-- Migration: Tabel Penerimaan Linen & Kartu Stok Linen RS
-- Jalankan file ini di MySQL (phpMyAdmin / CLI) untuk membuat tabel linen_receipts

CREATE TABLE IF NOT EXISTS `linen_receipts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `receipt_date` DATE NOT NULL,
  `duk_besar_in` INT UNSIGNED NOT NULL DEFAULT 0,
  `duk_besar_out` INT UNSIGNED NOT NULL DEFAULT 0,
  `duk_kecil_in` INT UNSIGNED NOT NULL DEFAULT 0,
  `duk_kecil_out` INT UNSIGNED NOT NULL DEFAULT 0,
  `duk_bolong_in` INT UNSIGNED NOT NULL DEFAULT 0,
  `duk_bolong_out` INT UNSIGNED NOT NULL DEFAULT 0,
  `duk_sedang_in` INT UNSIGNED NOT NULL DEFAULT 0,
  `duk_sedang_out` INT UNSIGNED NOT NULL DEFAULT 0,
  `jas_overlapping_in` INT UNSIGNED NOT NULL DEFAULT 0,
  `jas_overlapping_out` INT UNSIGNED NOT NULL DEFAULT 0,
  `atasan_ok_in` INT UNSIGNED NOT NULL DEFAULT 0,
  `atasan_ok_out` INT UNSIGNED NOT NULL DEFAULT 0,
  `handuk_kecil_in` INT UNSIGNED NOT NULL DEFAULT 0,
  `handuk_kecil_out` INT UNSIGNED NOT NULL DEFAULT 0,
  `signature_data` LONGTEXT DEFAULT NULL,
  `officer_name` VARCHAR(100) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `created_by` INT UNSIGNED DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_linen_receipt_date` (`receipt_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
