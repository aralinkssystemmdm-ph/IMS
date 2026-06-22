-- =========================================================================
-- COMPLETE BACKEND DATABASE SETUP FOR SCHOOL MONITORING & DELIVERY RECEIPTS 
-- =========================================================================
-- This script creates the required tables, keys, constraints, and indices,
-- sets up triggers and views, and disables Row-Level Security (RLS) to make
-- the tables "UNRESTRICTED". This avoids any policy violations and enables
-- frictionless real-time integration.

-- Enable UUID extension if not enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==========================================
-- 1. SCHOOL MONITORING MODULE TABLES & SCHEMAS
-- ==========================================

CREATE TABLE IF NOT EXISTS school_monitoring (
    id TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
    customer_code TEXT UNIQUE NOT NULL,
    school_name TEXT NOT NULL,
    program TEXT NOT NULL, -- ACE, HUB, NGS, TEACH, OTHER
    sales_team TEXT,
    class_opening TEXT,
    target_deployment_date TEXT,
    status INTEGER NOT NULL DEFAULT 1,
    status_dates JSONB NOT NULL DEFAULT '{}'::jsonb,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indices for faster querying and search lookups
CREATE INDEX IF NOT EXISTS idx_school_monitoring_customer_code ON school_monitoring(customer_code);
CREATE INDEX IF NOT EXISTS idx_school_monitoring_status ON school_monitoring(status);
CREATE INDEX IF NOT EXISTS idx_school_monitoring_program ON school_monitoring(program);

-- Automatically update updated_at trigger function
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Attach trigger to update timestamp
DROP TRIGGER IF EXISTS trigger_update_school_monitoring_timestamp ON school_monitoring;
CREATE TRIGGER trigger_update_school_monitoring_timestamp
    BEFORE UPDATE ON school_monitoring
    FOR EACH ROW
    EXECUTE FUNCTION update_modified_column();


-- ==========================================
-- 2. DELIVERY RECEIPTS TABLES & SCHEMAS
-- ==========================================

-- Main delivery_receipts table
CREATE TABLE IF NOT EXISTS delivery_receipts (
    dr_no TEXT PRIMARY KEY,
    date_accepted TEXT,
    client_code TEXT,
    delivered_to TEXT NOT NULL,
    address TEXT,
    agent TEXT,
    contact_person TEXT,
    contact_no TEXT,
    project TEXT DEFAULT 'ACE',
    moa TEXT,
    status TEXT NOT NULL,
    remarks TEXT,
    in_transit_date TIMESTAMP WITH TIME ZONE,
    delivered_date TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Hardware items sub-table
CREATE TABLE IF NOT EXISTS dr_hardware_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dr_no TEXT NOT NULL REFERENCES delivery_receipts(dr_no) ON DELETE CASCADE,
    item_code TEXT,
    description TEXT NOT NULL,
    qty INTEGER NOT NULL DEFAULT 1,
    unit TEXT DEFAULT 'pcs',
    specifications TEXT,
    remarks TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Service items sub-table
CREATE TABLE IF NOT EXISTS dr_service_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dr_no TEXT NOT NULL REFERENCES delivery_receipts(dr_no) ON DELETE CASCADE,
    qty INTEGER NOT NULL DEFAULT 1,
    unit TEXT DEFAULT 'service',
    service_details TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Signatories sub-table
CREATE TABLE IF NOT EXISTS dr_signatories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dr_no TEXT NOT NULL REFERENCES delivery_receipts(dr_no) ON DELETE CASCADE,
    role TEXT NOT NULL, -- 'Prepared By', 'Approved By', 'Delivered By', 'Received By'
    name TEXT NOT NULL,
    date_signed TIMESTAMP WITH TIME ZONE,
    signature_image TEXT,
    type TEXT DEFAULT 'typed', -- 'typed', 'drawn', 'pending'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indices for Delivery Receipts module performance
CREATE INDEX IF NOT EXISTS idx_delivery_receipts_status ON delivery_receipts(status);
CREATE INDEX IF NOT EXISTS idx_dr_hardware_items_dr_no ON dr_hardware_items(dr_no);
CREATE INDEX IF NOT EXISTS idx_dr_service_items_dr_no ON dr_service_items(dr_no);
CREATE INDEX IF NOT EXISTS idx_dr_signatories_dr_no ON dr_signatories(dr_no);

-- Attach timestamp triggers helper to delivery_receipts
DROP TRIGGER IF EXISTS trigger_update_delivery_receipts_timestamp ON delivery_receipts;
CREATE TRIGGER trigger_update_delivery_receipts_timestamp
    BEFORE UPDATE ON delivery_receipts
    FOR EACH ROW
    EXECUTE FUNCTION update_modified_column();


-- ==========================================
-- 3. DISABLE ROW LEVEL SECURITY (RLS) FOR UNRESTRICTED ACCESS
-- ==========================================

-- Disabling RLS removes all access restrictions so the web client 
-- can insert, update, select, and delete rows without policy violation issues.
-- This makes the tables "UNRESTRICTED" in your Supabase dashboard editor.

ALTER TABLE school_monitoring DISABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_receipts DISABLE ROW LEVEL SECURITY;
ALTER TABLE dr_hardware_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE dr_service_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE dr_signatories DISABLE ROW LEVEL SECURITY;

-- Also grant full public permissions for maximum reliability:
GRANT ALL ON TABLE school_monitoring TO anon, authenticated, service_role;
GRANT ALL ON TABLE delivery_receipts TO anon, authenticated, service_role;
GRANT ALL ON TABLE dr_hardware_items TO anon, authenticated, service_role;
GRANT ALL ON TABLE dr_service_items TO anon, authenticated, service_role;
GRANT ALL ON TABLE dr_signatories TO anon, authenticated, service_role;


-- ==========================================
-- 4. CONVENIENT DATABASE ANALYTICS VIEWS
-- ==========================================

-- View to get overall dispatch stage completion rate and active counts
CREATE OR REPLACE VIEW view_school_monitoring_summary AS
SELECT 
    program,
    COUNT(*) as total_schools_tracked,
    SUM(CASE WHEN status = 7 THEN 1 ELSE 0 END) as fully_delivered_schools,
    SUM(CASE WHEN status < 7 THEN 1 ELSE 0 END) as active_in_progress,
    ROUND((SUM(CASE WHEN status = 7 THEN 1 ELSE 0 END)::decimal / COUNT(*)::decimal) * 100, 2) as overall_deployment_success_rate
FROM 
    school_monitoring
GROUP BY 
    program;
