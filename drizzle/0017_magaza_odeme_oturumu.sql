ALTER TABLE erp.odeme_linkleri
  ADD COLUMN oturum_adresi_sifreli text,
  ADD COLUMN oturum_bitis timestamptz;
