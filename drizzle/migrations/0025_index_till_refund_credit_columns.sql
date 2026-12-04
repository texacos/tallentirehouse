CREATE INDEX IF NOT EXISTS credit_movements_refund_id_idx ON public.credit_movements (refund_id);
CREATE INDEX IF NOT EXISTS credit_movements_sale_id_idx ON public.credit_movements (sale_id);
CREATE INDEX IF NOT EXISTS till_refunds_customer_id_idx ON public.till_refunds (customer_id);
CREATE INDEX IF NOT EXISTS till_refunds_location_id_idx ON public.till_refunds (location_id);
CREATE INDEX IF NOT EXISTS till_refunds_register_id_idx ON public.till_refunds (register_id);
CREATE INDEX IF NOT EXISTS voucher_movements_voucher_id_idx ON public.voucher_movements (voucher_id);