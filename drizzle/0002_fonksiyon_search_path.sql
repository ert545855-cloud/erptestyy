-- Supabase güvenlik denetimi (function_search_path_mutable): tüm fonksiyonlarda sabit search_path
ALTER FUNCTION erp.aktif_firma_id() SET search_path = erp, pg_temp;
--> statement-breakpoint
ALTER FUNCTION erp.aktif_kullanici_id() SET search_path = erp, pg_temp;
--> statement-breakpoint
ALTER FUNCTION erp.guvenli_inet(text) SET search_path = erp, pg_temp;
--> statement-breakpoint
ALTER FUNCTION erp.degistirilemez() SET search_path = erp, pg_temp;
--> statement-breakpoint
ALTER FUNCTION erp.sonraki_belge_no(erp.belge_turu, erp.belge_yonu, int) SET search_path = erp, pg_temp;
