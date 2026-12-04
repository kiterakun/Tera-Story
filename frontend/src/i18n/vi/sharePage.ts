import type en from '../en';
import type { LocaleShape } from '../types';

const sharePage = {
  badge: 'Truyện được chia sẻ',
  publicFor: 'Liên kết công khai này hết hạn sau 30 ngày. Bạn chỉ đọc; lựa chọn của bạn không làm thay đổi truyện.',
  privacyNote: 'Quyền riêng tư của truyện chỉ ẩn tên và avatar của tác giả. Ai có liên kết đều có thể đọc truyện.',
  skip: 'Đến truyện được chia sẻ',
  createWorld: 'Tạo thế giới',
  createTitle: 'Kể câu chuyện của riêng bạn',
  createHint: 'Tạo thế giới, chọn nhân vật chính và viết chương đầu tiên.',
  contents: 'Các chương',
  chapter: 'Chương {count}',
  chapterCount: '{count} chương',
  world: 'Thế giới',
  expiresOn: 'Hết hạn {date}',
  readOnly: 'Bản chia sẻ chỉ đọc',
  loading: 'Đang tải truyện được chia sẻ…',
  unavailableTitle: 'Liên kết không khả dụng',
  expiredHint: 'Liên kết này có thể đã hết hạn hoặc bị gỡ.',
  invalidLink: 'Liên kết chia sẻ chưa đầy đủ.',
  retry: 'Thử lại',
  backHome: 'Về Tera-Story',
  emptyTitle: 'Chưa có chương trong bản chia sẻ',
  emptyHint: 'Người tạo chưa hoàn thành chương nào trong lượt chơi này.',
  status: {
    active: 'Đang diễn ra',
    paused: 'Tạm dừng',
    completed: 'Đã hoàn thành',
  },
} satisfies LocaleShape<typeof en.sharePage>;

export default { sharePage };
