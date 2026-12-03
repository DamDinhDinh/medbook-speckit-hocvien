export const state = {
  user: null,
  users: [],
  specializations: [],
  doctors: [],
  selectedDoctorId: null,
};

export const labels = {
  patient: "Bệnh nhân",
  staff: "Nhân viên",
  booked: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  cancelled: "Đã hủy",
  in_person: "Khám trực tiếp",
  online: "Tư vấn online",
  available: "Còn trống",
  waiting: "Đang chờ",
  offered: "Đang có đề xuất",
  fulfilled: "Đã nhận lịch",
  normal: "Bình thường",
  high: "Ưu tiên cao",
  urgent: "Khẩn cấp",
  pending: "Chờ phản hồi",
  accepted: "Đã chấp nhận",
  declined: "Đã từ chối",
  expired: "Hết hạn",
  revoked: "Đã thu hồi",
};
