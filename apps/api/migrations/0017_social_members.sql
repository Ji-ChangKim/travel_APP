-- 기존 로그인 시도와 그 소유자를 보존하면서 SQLite의 공급자 CHECK를 교체한다.
CREATE TABLE oauth_handoffs_next (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK(provider IN ('google','kakao','naver','facebook','apple')),
  challenge TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  guest_token TEXT,
  session_token TEXT,
  code_hash TEXT UNIQUE,
  expires_at INTEGER NOT NULL,
  launched_at INTEGER,
  session_user_id TEXT REFERENCES user(id) ON DELETE CASCADE,
  guest_user_id TEXT REFERENCES user(id) ON DELETE CASCADE
);
INSERT INTO oauth_handoffs_next(id,provider,challenge,redirect_uri,guest_token,session_token,code_hash,expires_at,launched_at,session_user_id,guest_user_id)
SELECT id,provider,challenge,redirect_uri,guest_token,session_token,code_hash,expires_at,launched_at,session_user_id,guest_user_id FROM oauth_handoffs;
DROP TABLE oauth_handoffs;
ALTER TABLE oauth_handoffs_next RENAME TO oauth_handoffs;
CREATE INDEX oauth_handoffs_expiry ON oauth_handoffs(expires_at);
CREATE INDEX oauth_handoff_session_owner ON oauth_handoffs(session_user_id);
CREATE INDEX oauth_handoff_guest_owner ON oauth_handoffs(guest_user_id);
CREATE TRIGGER deletion_guard_handoff_insert BEFORE INSERT ON oauth_handoffs WHEN EXISTS(SELECT 1 FROM account_deletion_jobs WHERE user_id=NEW.session_user_id OR user_id=NEW.guest_user_id) BEGIN SELECT RAISE(ABORT,'ACCOUNT_DELETION_PENDING'); END;
CREATE TRIGGER deletion_guard_handoff_update BEFORE UPDATE ON oauth_handoffs WHEN EXISTS(SELECT 1 FROM account_deletion_jobs WHERE user_id=NEW.session_user_id OR user_id=NEW.guest_user_id) BEGIN SELECT RAISE(ABORT,'ACCOUNT_DELETION_PENDING'); END;

-- 로그인 수단별 집계에 쓰는 active_google_members와 별도로 프로필 편집 자격을 확인한다.
CREATE VIEW active_login_members AS
SELECT u.id AS user_id FROM user u
WHERE u.isAnonymous=0
  AND EXISTS(SELECT 1 FROM account a WHERE a.userId=u.id AND a.providerId IN ('google','kakao','naver','facebook','apple','credential'))
  AND NOT EXISTS(SELECT 1 FROM account_retirements r WHERE r.user_id=u.id)
  AND NOT EXISTS(SELECT 1 FROM account_deletion_jobs d WHERE d.user_id=u.id);
