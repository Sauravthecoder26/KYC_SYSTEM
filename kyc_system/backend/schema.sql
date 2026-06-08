-- =========================================================
-- Director + Company KYC Schema (PostgreSQL)
-- Run this file once to set up your database
-- =========================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1) Companies
CREATE TABLE IF NOT EXISTS companies (
  company_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name          VARCHAR(200) NOT NULL,
  cin_or_registration_no VARCHAR(100),
  incorporation_date    DATE,
  contact_email         VARCHAR(200),
  contact_phone         VARCHAR(30),
  created_at            TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_companies_contact_email ON companies(contact_email);

-- 2) Directors (DIN unique PER COMPANY)
CREATE TABLE IF NOT EXISTS directors (
  director_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id            UUID NOT NULL REFERENCES companies(company_id) ON DELETE CASCADE,
  director_full_name    VARCHAR(200) NOT NULL,
  father_or_spouse_name VARCHAR(200),
  director_din          VARCHAR(20) NOT NULL,
  din_status            VARCHAR(50),
  date_of_birth         DATE,
  nationality           VARCHAR(80),
  gender                VARCHAR(10),
  address_line1         VARCHAR(200),
  address_line2         VARCHAR(200),
  city                  VARCHAR(100),
  state                 VARCHAR(100),
  pincode               VARCHAR(20),
  country               VARCHAR(80),
  created_at            TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_directors_company_din UNIQUE (company_id, director_din)
);

CREATE INDEX IF NOT EXISTS idx_directors_company_id ON directors(company_id);
CREATE INDEX IF NOT EXISTS idx_directors_din ON directors(director_din);

-- 3) KYC document types (master list)
CREATE TABLE IF NOT EXISTS kyc_document_types (
  document_type_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_type_code   VARCHAR(50) NOT NULL UNIQUE,
  document_type_name   VARCHAR(150) NOT NULL,
  description          TEXT
);

INSERT INTO kyc_document_types (document_type_code, document_type_name, description) VALUES
  ('PAN',           'Permanent Account Number (PAN)', 'Identity document'),
  ('AADHAAR',       'Aadhaar',                        'Identity document'),
  ('PASSPORT',      'Passport',                       'Identity document'),
  ('VOTER_ID',      'Voter ID',                       'Identity document'),
  ('ADDRESS_PROOF', 'Address Proof',                  'Proof of address'),
  ('DIRECTOR_PHOTO','Director Photo',                 'Passport-size photograph'),
  ('SIGNATURE',     'Signature',                      'Signed document'),
  ('BANK_PROOF',    'Bank Proof',                     'Bank document (optional)'),
  ('OTHER',         'Other',                          'Any other document')
ON CONFLICT (document_type_code) DO NOTHING;

-- 4) Company-specific KYC requirements
CREATE TABLE IF NOT EXISTS company_kyc_requirements (
  company_id       UUID NOT NULL REFERENCES companies(company_id) ON DELETE CASCADE,
  document_type_id UUID NOT NULL REFERENCES kyc_document_types(document_type_id) ON DELETE RESTRICT,
  is_mandatory     BOOLEAN NOT NULL DEFAULT TRUE,
  display_order    INT,
  created_at       TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMP NOT NULL DEFAULT NOW(),
  PRIMARY KEY (company_id, document_type_id)
);

-- 5) Director KYC documents (one row per uploaded file)
CREATE TABLE IF NOT EXISTS director_kyc_documents (
  kyc_document_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  director_id      UUID NOT NULL REFERENCES directors(director_id) ON DELETE CASCADE,
  document_type_id UUID NOT NULL REFERENCES kyc_document_types(document_type_id) ON DELETE RESTRICT,
  document_number  VARCHAR(120),
  issue_date       DATE,
  expiry_date      DATE,
  upload_file_url  TEXT NOT NULL,
  uploaded_filename VARCHAR(255),
  mime_type        VARCHAR(100),
  file_size_bytes  BIGINT,
  status           VARCHAR(30) NOT NULL DEFAULT 'pending',
  is_verified      BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by      VARCHAR(120),
  verified_at      TIMESTAMP,
  created_at       TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_director_kyc_status CHECK (status IN ('pending', 'approved', 'rejected'))
);

CREATE INDEX IF NOT EXISTS idx_director_kyc_director_id ON director_kyc_documents(director_id);
CREATE INDEX IF NOT EXISTS idx_director_kyc_doc_type    ON director_kyc_documents(document_type_id);
CREATE INDEX IF NOT EXISTS idx_director_kyc_status      ON director_kyc_documents(status);

-- 6) Director KYC approval summary
CREATE TABLE IF NOT EXISTS director_kyc_summaries (
  director_id          UUID PRIMARY KEY REFERENCES directors(director_id) ON DELETE CASCADE,
  overall_status       VARCHAR(30) NOT NULL DEFAULT 'pending',
  required_missing_cnt INT NOT NULL DEFAULT 0,
  last_evaluated_at    TIMESTAMP,
  evaluated_by         VARCHAR(120),
  created_at           TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_director_overall_status CHECK (overall_status IN ('pending', 'approved', 'rejected'))
);

-- 7) Audit logs
CREATE TABLE IF NOT EXISTS director_kyc_audit_logs (
  audit_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  director_id     UUID NOT NULL REFERENCES directors(director_id) ON DELETE CASCADE,
  kyc_document_id UUID REFERENCES director_kyc_documents(kyc_document_id) ON DELETE SET NULL,
  action          VARCHAR(50) NOT NULL,
  remarks         TEXT,
  performed_by    VARCHAR(120),
  performed_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_director_id ON director_kyc_audit_logs(director_id);

-- 8) Auto updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_companies_updated_at ON companies;
CREATE TRIGGER trg_companies_updated_at BEFORE UPDATE ON companies FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_directors_updated_at ON directors;
CREATE TRIGGER trg_directors_updated_at BEFORE UPDATE ON directors FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_company_req_updated_at ON company_kyc_requirements;
CREATE TRIGGER trg_company_req_updated_at BEFORE UPDATE ON company_kyc_requirements FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_director_kyc_updated_at ON director_kyc_documents;
CREATE TRIGGER trg_director_kyc_updated_at BEFORE UPDATE ON director_kyc_documents FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_director_summary_updated_at ON director_kyc_summaries;
CREATE TRIGGER trg_director_summary_updated_at BEFORE UPDATE ON director_kyc_summaries FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 9) Auto-create summary row when director is added
CREATE OR REPLACE FUNCTION ensure_director_kyc_summary()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO director_kyc_summaries (director_id)
  VALUES (NEW.director_id)
  ON CONFLICT (director_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ensure_summary_on_directors ON directors;
CREATE TRIGGER trg_ensure_summary_on_directors AFTER INSERT ON directors FOR EACH ROW EXECUTE FUNCTION ensure_director_kyc_summary();

-- 10) Recompute director KYC summary
CREATE OR REPLACE FUNCTION recompute_director_kyc_summary(p_director_id UUID)
RETURNS VOID AS $$
DECLARE
  v_company_id UUID;
  v_missing_cnt INT;
BEGIN
  SELECT company_id INTO v_company_id FROM directors WHERE director_id = p_director_id;
  IF v_company_id IS NULL THEN RETURN; END IF;
  SELECT COUNT(*) INTO v_missing_cnt
  FROM company_kyc_requirements cr
  WHERE cr.company_id = v_company_id AND cr.is_mandatory = TRUE
    AND NOT EXISTS (
      SELECT 1 FROM director_kyc_documents dkd
      WHERE dkd.director_id = p_director_id
        AND dkd.document_type_id = cr.document_type_id
        AND dkd.status = 'approved'
    );
  UPDATE director_kyc_summaries
  SET required_missing_cnt = v_missing_cnt,
      overall_status = CASE WHEN v_missing_cnt = 0 THEN 'approved' ELSE 'pending' END,
      last_evaluated_at = NOW()
  WHERE director_id = p_director_id;
END;
$$ LANGUAGE plpgsql;

-- 11) Trigger to recompute summary after doc change
CREATE OR REPLACE FUNCTION trg_recompute_summary_after_doc_change()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM recompute_director_kyc_summary(NEW.director_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_recompute_summary_on_doc_update ON director_kyc_documents;
CREATE TRIGGER trg_recompute_summary_on_doc_update
AFTER INSERT OR UPDATE OF status ON director_kyc_documents
FOR EACH ROW EXECUTE FUNCTION trg_recompute_summary_after_doc_change();
