<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: auth/login.php
 * Module 1: Admin Authentication (Secure Login)
 * ============================================================================
 *
 * BCA Academic Explanation — How Secure PHP Login Works:
 * ------------------------------------------------------
 * 1. CSRF Protection:
 *    Every POST login form includes a hidden per-session CSRF token verified
 *    with timing-safe hash_equals() before touching the database.
 *
 * 2. Prepared Statement Lookup:
 *    We fetch the admin row by email using a parameterized PDO query
 *    (WHERE email = :email LIMIT 1). User input is NEVER concatenated into SQL.
 *
 * 3. Bcrypt Password Verification:
 *    Passwords are stored as salted bcrypt hashes via password_hash().
 *    During login, password_verify($plainPassword, $row['password_hash'])
 *    checks the password safely in constant time.
 *
 * 4. Session Fixation Prevention:
 *    Upon successful authentication, session_regenerate_id(true) issues a
 *    brand-new session ID and deletes the old pre-login session file.
 *
 * 5. Brute-Force Rate Limiting:
 *    After 5 consecutive failed attempts, login is temporarily paused for
 *    3 minutes within the session to deter automated password guessing.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/app.php';

// If already signed in, go straight to the Dashboard
if (!empty($_SESSION['admin_id'])) {
    redirect('/modules/dashboard/index.php');
}

$shopSettings = get_shop_settings();
$flashMessage = get_flash();
$errorMessage = '';
$emailInput   = '';

// Initialize session-based failed attempt tracking
$maxAttempts    = 5;
$lockoutSeconds = 180;
$failedAttempts = (int) ($_SESSION['login_failed_attempts'] ?? 0);
$lockedUntil    = (int) ($_SESSION['login_locked_until'] ?? 0);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $emailInput = trim((string) ($_POST['email'] ?? ''));
    $password   = (string) ($_POST['password'] ?? '');
    $csrfToken  = (string) ($_POST['csrf_token'] ?? '');

    if (!verify_csrf($csrfToken)) {
        $errorMessage = 'Security token mismatch. Please refresh the page and try again.';
    } elseif ($lockedUntil > time()) {
        $remaining = $lockedUntil - time();
        $errorMessage = "Too many failed login attempts. Please wait {$remaining} seconds before trying again.";
    } elseif ($emailInput === '' || !filter_var($emailInput, FILTER_VALIDATE_EMAIL)) {
        $errorMessage = 'Please enter a valid administrator email address.';
    } elseif ($password === '') {
        $errorMessage = 'Please enter your password.';
    } else {
        try {
            $pdo = get_db();
            $stmt = $pdo->prepare(
                'SELECT id, full_name, email, password_hash, role, is_active
                 FROM admins
                 WHERE email = :email
                 LIMIT 1'
            );
            $stmt->execute([':email' => strtolower($emailInput)]);
            $admin = $stmt->fetch();

            // Verify account exists, is active, and password matches bcrypt hash
            if ($admin && (int) $admin['is_active'] === 1 && password_verify($password, (string) $admin['password_hash'])) {
                // Upgrade hash automatically if PHP's default cost/algorithm strengthens
                if (password_needs_rehash((string) $admin['password_hash'], PASSWORD_BCRYPT)) {
                    $newHash = password_hash($password, PASSWORD_BCRYPT);
                    $rehashStmt = $pdo->prepare('UPDATE admins SET password_hash = :hash WHERE id = :id');
                    $rehashStmt->execute([':hash' => $newHash, ':id' => $admin['id']]);
                }

                // Reset brute-force counters and regenerate session ID
                unset($_SESSION['login_failed_attempts'], $_SESSION['login_locked_until']);
                session_regenerate_id(true);

                // Persist authenticated identity in server-side PHP session
                $_SESSION['admin_id']      = (int) $admin['id'];
                $_SESSION['admin_name']    = (string) $admin['full_name'];
                $_SESSION['admin_email']   = (string) $admin['email'];
                $_SESSION['admin_role']    = (string) $admin['role'];
                $_SESSION['last_activity'] = time();

                // Record last login timestamp in MySQL
                $updateLogin = $pdo->prepare('UPDATE admins SET last_login_at = NOW() WHERE id = :id');
                $updateLogin->execute([':id' => $admin['id']]);

                set_flash('success', 'Welcome back, ' . (string) $admin['full_name'] . '.');
                redirect('/modules/dashboard/index.php');
            } else {
                // Use generic failure copy so attackers cannot enumerate valid emails
                $failedAttempts++;
                $_SESSION['login_failed_attempts'] = $failedAttempts;

                if ($failedAttempts >= $maxAttempts) {
                    $_SESSION['login_locked_until'] = time() + $lockoutSeconds;
                    $errorMessage = 'Too many failed attempts. Login has been temporarily locked for 3 minutes.';
                } else {
                    $left = $maxAttempts - $failedAttempts;
                    $errorMessage = "Invalid email or password. {$left} attempt(s) remaining.";
                }
            }
        } catch (PDOException $e) {
            error_log('[VastraFlow Auth Error] ' . $e->getMessage());
            $errorMessage = 'Unable to verify credentials right now. Please check database connectivity.';
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Admin Sign In — <?= e((string) $shopSettings['shop_name']) ?></title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230D9488'/%3E%3Ctext x='16' y='21' font-family='sans-serif' font-size='14' font-weight='700' fill='%23fff' text-anchor='middle'%3EST%3C/text%3E%3C/svg%3E">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700&display=swap" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link rel="stylesheet" href="<?= e(app_url('/assets/css/style.css')) ?>">
</head>
<body class="vf-body">
  <div class="vf-auth-layout">
    <section class="vf-auth-brand-panel" aria-label="StoreTrack Overview">
      <div>
        <div class="vf-brand-link mb-5">
          <span class="vf-brand-mark" aria-hidden="true">ST</span>
          <span class="vf-brand-name">StoreTrack</span>
        </div>
        <h1 class="vf-auth-hero-title">Smart Clothing Shop Management</h1>
        <p class="vf-auth-hero-copy">
          Unified size-and-colour inventory tracking, GST counter billing, supplier restocks, size exchanges, and live profitability analytics.
        </p>
      </div>

      <div class="vf-auth-highlights">
        <div class="vf-auth-highlight-row">
          <span class="vf-auth-highlight-label">Inventory Accuracy</span>
          <span class="vf-auth-highlight-desc">Variant-level S–XXL &amp; colour stock with zero negative counts.</span>
        </div>
        <div class="vf-auth-highlight-row">
          <span class="vf-auth-highlight-label">GST Counter POS</span>
          <span class="vf-auth-highlight-desc">Instant INR invoices with configurable GST and atomic stock updates.</span>
        </div>
        <div class="vf-auth-highlight-row">
          <span class="vf-auth-highlight-label">Store Profile</span>
          <span class="vf-auth-highlight-desc"><?= e((string) $shopSettings['shop_name']) ?> &middot; <?= e((string) $shopSettings['city']) ?></span>
        </div>
      </div>
    </section>

    <main class="vf-auth-form-panel">
      <div class="vf-auth-card">
        <div class="mb-4">
          <h2 class="vf-auth-title">Administrator Sign In</h2>
          <p class="vf-auth-subtitle">Enter your store credentials to access the management dashboard.</p>
        </div>

        <?php if ($flashMessage !== null): ?>
          <div class="alert vf-alert vf-alert-<?= e($flashMessage['type']) ?> mb-3" role="alert">
            <?= e($flashMessage['message']) ?>
          </div>
        <?php endif; ?>

        <?php if ($errorMessage !== ''): ?>
          <div class="alert vf-alert vf-alert-danger mb-3" role="alert">
            <?= e($errorMessage) ?>
          </div>
        <?php endif; ?>

        <form method="POST" action="<?= e(app_url('/auth/login.php')) ?>" id="vfLoginForm" novalidate>
          <?= csrf_field() ?>

          <div class="mb-3">
            <label for="email" class="form-label">Email Address</label>
            <input
              type="email"
              class="form-control"
              id="email"
              name="email"
              value="<?= e($emailInput) ?>"
              placeholder="admin@storetrack.in"
              autocomplete="username"
              required
              autofocus
            >
          </div>

          <div class="mb-4">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <label for="password" class="form-label mb-0">Password</label>
              <button type="button" class="vf-text-action" id="vfTogglePassword" aria-controls="password">
                Show
              </button>
            </div>
            <input
              type="password"
              class="form-control"
              id="password"
              name="password"
              placeholder="Enter your password"
              autocomplete="current-password"
              required
            >
          </div>

          <button type="submit" class="btn vf-btn-primary w-100 py-2">
            Sign In to Dashboard
          </button>
        </form>

        <div class="vf-auth-footnote mt-4">
          Protected by PHP PDO prepared statements, bcrypt hashing, and HttpOnly session cookies.
        </div>
      </div>
    </main>
  </div>

  <script>
    (function () {
      const toggleBtn = document.getElementById('vfTogglePassword');
      const passwordInput = document.getElementById('password');
      if (toggleBtn && passwordInput) {
        toggleBtn.addEventListener('click', function () {
          const isHidden = passwordInput.type === 'password';
          passwordInput.type = isHidden ? 'text' : 'password';
          toggleBtn.textContent = isHidden ? 'Hide' : 'Show';
        });
      }
    })();
  </script>
</body>
</html>
