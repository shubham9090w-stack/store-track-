<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: includes/footer.php
 * Purpose: Shared layout footer, toast notification region, and JS bundles.
 * ============================================================================
 */

declare(strict_types=1);
?>
      </main>
    </div>
  </div>

  <div class="vf-toast-container" id="vfToastContainer" aria-live="polite" aria-atomic="true"></div>

  <div class="modal fade" id="vfConfirmModal" tabindex="-1" aria-labelledby="vfConfirmModalTitle" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered modal-sm">
      <div class="modal-content">
        <div class="modal-header">
          <h5 class="modal-title" id="vfConfirmModalTitle">Confirm Action</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body small text-muted" id="vfConfirmModalBody">
          Are you sure you want to proceed?
        </div>
        <div class="modal-footer">
          <button type="button" class="btn vf-btn-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
          <button type="button" class="btn vf-btn-danger-outline btn-sm" id="vfConfirmModalProceed">Confirm</button>
        </div>
      </div>
    </div>
  </div>

  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
  <script src="<?= e(app_url('/assets/js/main.js')) ?>"></script>
  <?php if (!empty($pageScripts) && is_array($pageScripts)): ?>
    <?php foreach ($pageScripts as $scriptPath): ?>
      <script src="<?= e(app_url((string) $scriptPath)) ?>"></script>
    <?php endforeach; ?>
  <?php endif; ?>
</body>
</html>
