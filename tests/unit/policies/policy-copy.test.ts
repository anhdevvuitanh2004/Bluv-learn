import { describe, expect, it } from 'vitest';
import enMessages from '../../../messages/en.json';
import viMessages from '../../../messages/vi.json';

const locales = [
  {
    name: 'English',
    policy: enMessages.policies,
    localPreview: 'local preview',
    browserHeldExport: /guest progress still stored in this browser/,
    importedCompletionsIncluded: /export includes completed lessons imported from your browser into your account/,
    sharedVerificationPage: /verification pages, including pages opened from (your )?share link/,
    validDeletionRequest: /otherwise valid deletion request/,
  },
  {
    name: 'Vietnamese',
    policy: viMessages.policies,
    localPreview: 'bản xem trước cục bộ',
    browserHeldExport: /tiến độ khách vẫn còn lưu trong trình duyệt/,
    importedCompletionsIncluded: /bản xuất bao gồm các bài học đã hoàn thành được nhập từ trình duyệt vào tài khoản/,
    sharedVerificationPage: /trang xác minh.*bao gồm trang được mở từ liên kết chia sẻ/,
    validDeletionRequest: /yêu cầu xóa tài khoản hợp lệ/,
  },
] as const;

describe.each(locales)(
  '$name policy copy',
  ({
    policy,
    localPreview,
    browserHeldExport,
    importedCompletionsIncluded,
    sharedVerificationPage,
    validDeletionRequest,
  }) => {
    it('states that account deletion is unavailable until a configured request succeeds', () => {
      const deletion = policy.privacy.sections.deletion.paragraph1.toLowerCase();
      const accountTerms = policy.terms.sections.accounts.paragraph1.toLowerCase();

      expect(deletion).toContain(localPreview);
      expect(deletion).toMatch(/unavailable|không khả dụng/);
      expect(deletion).toMatch(/not configured|chưa được cấu hình/);
      expect(deletion).toMatch(/request returns.*unavailable|yêu cầu.*trả về.*không khả dụng/);
      expect(deletion).toMatch(validDeletionRequest);
      expect(deletion).toMatch(/does not start|không bắt đầu/);
      expect(deletion).toMatch(/revoke access|thu hồi quyền truy cập/);
      expect(deletion).toMatch(/cancellation email|email hướng dẫn hủy/);
      expect(deletion).toMatch(/30-day|30 ngày/);
      expect(deletion).toMatch(/only after|chỉ .* khi/);
      expect(accountTerms).toMatch(/unavailable|không khả dụng/);
      expect(accountTerms).toMatch(/only after|chỉ .* khi/);
    });

    it('describes account email as templates without promising delivery', () => {
      const email = policy.privacy.sections.storage.paragraph1.toLowerCase();

      expect(email).toMatch(/verification|xác minh/);
      expect(email).toMatch(/password.reset|đặt lại mật khẩu/);
      expect(email).toMatch(/template|mẫu email/);
      expect(email).toMatch(/not configured|chưa được cấu hình/);
      expect(email).toMatch(/does not mean.*delivered|không đồng nghĩa.*được gửi/);
    });

    it('explains that importing guest progress adds completions and keeps the browser copy', () => {
      const privacy = policy.privacy.sections.learning.paragraph1.toLowerCase();
      const about = policy.about.sections.learning.paragraph1.toLowerCase();

      expect(privacy).toMatch(/guest progress|tiến độ khách/);
      expect(privacy).toMatch(/valid completions|bài học hợp lệ đã hoàn thành/);
      expect(privacy).toMatch(/does not remove|không (?:bị )?xóa/);
      expect(privacy).toMatch(/browser copy|bản sao trong trình duyệt/);
      expect(about).toMatch(/guest progress may be stored|tiến độ khách có thể được lưu/);
      expect(about).toMatch(/remains available|còn truy cập được/);
      expect(about).toMatch(/cleared or unavailable|bị xóa hoặc không khả dụng/);
    });

    it('separates the stored certificate name from active public-display consent', () => {
      const privacy = policy.privacy.sections.certificates.paragraph1.toLowerCase();
      const terms = policy.terms.sections.certificates.paragraph1.toLowerCase();

      for (const copy of [privacy, terms]) {
        expect(copy).toMatch(/separately from.*consent|riêng.*đồng ý/);
        expect(copy).toMatch(/only while.*consent is active|chỉ.*khi.*đồng ý.*còn hiệu lực/);
      }
    });

    it('covers verification pages opened from shared links, later downloads, and third-party cached copies', () => {
      const withdrawal = policy.privacy.sections.certificates.paragraph2.toLowerCase();
      const privacy = policy.privacy.sections.certificates.paragraph1.toLowerCase();
      const terms = policy.terms.sections.certificates.paragraph1.toLowerCase();

      expect(withdrawal).toMatch(/verification pages|trang xác minh/);
      expect(`${privacy} ${withdrawal} ${terms}`).toMatch(sharedVerificationPage);
      expect(`${privacy} ${withdrawal} ${terms}`).not.toMatch(/previews|bản xem trước/);
      expect(withdrawal).toMatch(/later.*downloads|bản tải.*mới/);
      expect(withdrawal).toMatch(/third.part|bên thứ ba/);
      expect(withdrawal).toMatch(/cached|bộ nhớ đệm/);
      expect(withdrawal).toMatch(/cannot be recalled|không thể thu hồi/);

      expect(terms).toMatch(/verification pages|trang xác minh/);
      expect(terms).toMatch(sharedVerificationPage);
      expect(terms).toMatch(/later.*downloads|bản tải.*mới/);
      expect(terms).toMatch(/outside bluv.learn|bên ngoài bluv.learn/);
    });

    it('ties assessment results to the content version used in that attempt', () => {
      const result = policy.terms.sections.learning.paragraph1.toLowerCase();

      expect(result).toMatch(/content version used in that attempt|phiên bản nội dung.*chính lần làm đó/);
    });

    it('limits the account export to profile information and completed lessons', () => {
      const account = policy.privacy.sections.account.paragraph1.toLowerCase();

      expect(account).toMatch(/account export|bản xuất tài khoản/);
      expect(account).toMatch(/profile information|thông tin hồ sơ/);
      expect(account).toMatch(/completed lessons|bài học đã hoàn thành/);
      expect(account).toMatch(/does not include|không bao gồm/);
      expect(account).toMatch(browserHeldExport);
      expect(account).toMatch(importedCompletionsIncluded);
      expect(account).toMatch(/assessment attempts|các lần làm bài đánh giá/);
      expect(account).toMatch(/certificates|chứng chỉ/);
    });
  },
);

function catalogShape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(catalogShape);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, catalogShape(child)]));
  }
  return typeof value;
}

describe('policy catalog parity', () => {
  it('keeps the English and Vietnamese policy data shapes aligned for the shared renderer', () => {
    expect(catalogShape(enMessages.policies)).toEqual(catalogShape(viMessages.policies));
    expect(enMessages.policies.localPreviewLabel.toLowerCase()).toContain('preview');
    expect(viMessages.policies.localPreviewLabel.toLowerCase()).toContain('xem trước cục bộ');
  });

  it('shows the date of the current policy-copy revision in both locales', () => {
    expect(enMessages.policies.lastUpdated).toBe('Product copy last updated December 20, 2026.');
    expect(viMessages.policies.lastUpdated).toBe('Nội dung sản phẩm được cập nhật lần cuối ngày 20 tháng 12 năm 2026.');
  });
});
