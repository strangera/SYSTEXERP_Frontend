import { TlsKeyboardService } from './tls-keyboard.service';

describe('TlsKeyboardService', () => {
  const service = new TlsKeyboardService();

  describe('maxPages', () => {
    it('yCount=5 時最多 19 頁', () => {
      expect(service.maxPages(5)).toBe(19);
    });

    it('yCount=4 時最多 24 頁', () => {
      expect(service.maxPages(4)).toBe(24);
    });

    it('最後一頁的列號不超過 2 碼', () => {
      const lastPage = service.buildGrid(service.maxPages(5) - 1, 8, 5);
      expect(lastPage[0].code).toBe('0191');
      expect(lastPage[lastPage.length - 1].code).toBe('0895');
    });
  });
});
