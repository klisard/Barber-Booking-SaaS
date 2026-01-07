-- Enable Row Level Security on all tenant-owned tables
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_working_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_time_off ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_sessions ENABLE ROW LEVEL SECURITY;

-- Helper function to get user's tenant IDs
CREATE OR REPLACE FUNCTION get_user_tenant_ids()
RETURNS SETOF UUID AS $$
  SELECT tenant_id FROM memberships WHERE user_id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Tenants policies
CREATE POLICY "Users can view their own tenants"
  ON tenants FOR SELECT
  USING (id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can update their own tenants"
  ON tenants FOR UPDATE
  USING (id IN (SELECT get_user_tenant_ids()));

-- Memberships policies
CREATE POLICY "Users can view memberships for their tenants"
  ON memberships FOR SELECT
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can insert memberships for their tenants"
  ON memberships FOR INSERT
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can update memberships for their tenants"
  ON memberships FOR UPDATE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can delete memberships for their tenants"
  ON memberships FOR DELETE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

-- Services policies
CREATE POLICY "Users can view services for their tenants"
  ON services FOR SELECT
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can insert services for their tenants"
  ON services FOR INSERT
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can update services for their tenants"
  ON services FOR UPDATE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can delete services for their tenants"
  ON services FOR DELETE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

-- Staff policies
CREATE POLICY "Users can view staff for their tenants"
  ON staff FOR SELECT
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can insert staff for their tenants"
  ON staff FOR INSERT
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can update staff for their tenants"
  ON staff FOR UPDATE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can delete staff for their tenants"
  ON staff FOR DELETE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

-- Staff working hours policies
CREATE POLICY "Users can view working hours for their tenants"
  ON staff_working_hours FOR SELECT
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can insert working hours for their tenants"
  ON staff_working_hours FOR INSERT
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can update working hours for their tenants"
  ON staff_working_hours FOR UPDATE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can delete working hours for their tenants"
  ON staff_working_hours FOR DELETE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

-- Staff time off policies
CREATE POLICY "Users can view time off for their tenants"
  ON staff_time_off FOR SELECT
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can insert time off for their tenants"
  ON staff_time_off FOR INSERT
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can update time off for their tenants"
  ON staff_time_off FOR UPDATE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can delete time off for their tenants"
  ON staff_time_off FOR DELETE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

-- Customers policies
CREATE POLICY "Users can view customers for their tenants"
  ON customers FOR SELECT
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can insert customers for their tenants"
  ON customers FOR INSERT
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can update customers for their tenants"
  ON customers FOR UPDATE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can delete customers for their tenants"
  ON customers FOR DELETE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

-- Bookings policies
CREATE POLICY "Users can view bookings for their tenants"
  ON bookings FOR SELECT
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can insert bookings for their tenants"
  ON bookings FOR INSERT
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can update bookings for their tenants"
  ON bookings FOR UPDATE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can delete bookings for their tenants"
  ON bookings FOR DELETE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

-- Bot settings policies
CREATE POLICY "Users can view bot settings for their tenants"
  ON bot_settings FOR SELECT
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can insert bot settings for their tenants"
  ON bot_settings FOR INSERT
  WITH CHECK (tenant_id IN (SELECT get_user_tenant_ids()));

CREATE POLICY "Users can update bot settings for their tenants"
  ON bot_settings FOR UPDATE
  USING (tenant_id IN (SELECT get_user_tenant_ids()));

-- Bot sessions policies (read-only for dashboard, full access via service role)
CREATE POLICY "Users can view bot sessions for their tenants"
  ON bot_sessions FOR SELECT
  USING (tenant_id IN (SELECT get_user_tenant_ids()));
