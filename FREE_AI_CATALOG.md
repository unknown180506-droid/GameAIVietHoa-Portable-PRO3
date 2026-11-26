# Danh mục AI — Game AI Việt Hóa Portable PRO 1.3.8

**Ngày đối chiếu:** 26/11/2026. Model, giá và quota có thể thay đổi theo thời gian, khu vực, tài khoản và project.

## A. Nhóm miễn phí / Free Tier / Trial / Local

| Nhà cung cấp | Model mặc định / khả dụng | Điều kiện và giới hạn | Ghi chú cho dịch game |
|---|---|---|---|
| Google Gemini API | `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite` | Google AI Studio Free Tier; quota/rate limits theo model, project và khu vực. | Tài liệu Google ghi các model trên có giá token $0 ở Free Tier tại thời điểm đối chiếu. Nội dung Free Tier có thể được dùng để cải thiện sản phẩm Google; không gửi dữ liệu riêng tư/nhạy cảm. Ứng dụng khóa whitelist ở phía máy chủ để không gửi nhầm model ngoài nhóm free. |
| OpenRouter Free | `openrouter/free` hoặc model ID kết thúc bằng `:free` | API key miễn phí; free variants hiện có giới hạn theo phút/ngày và có thể thay đổi. | `openrouter/free` tự chọn model free tương thích. Danh sách model miễn phí biến động; ứng dụng chỉ chấp nhận `openrouter/free` hoặc hậu tố `:free`, không tự chuyển qua model trả phí. Một số model $0 không mang hậu tố `:free` có điều kiện tài khoản riêng. |
| Cloudflare Workers AI | `@cf/google/gemma-4-26b-a4b-it` | Workers Free có quota 10.000 Neurons/ngày. Khi hết quota trên Free, request bị từ chối; tài khoản/plan trả phí có thể phát sinh chi phí. | Dùng đúng model được cấu hình và kiểm tra Dashboard trước khi chạy dự án lớn. Cần API token và Account ID. |
| Cohere Trial | `command-a-plus-05-2026` | Trial key miễn phí có giới hạn; tài liệu Cohere nêu 1.000 API calls/tháng và rate limit riêng. | Là key thử nghiệm, không phải production API không giới hạn. Ứng dụng khóa model này trong nhánh Trial. |
| Ollama Local | Ví dụ `qwen2.5:7b` hoặc model đã tải | Không tính phí API; người dùng tự tải model và chịu chi phí điện/phần cứng. | Nội dung không cần gửi lên cloud. Cần cài Ollama riêng và tải model; RAM/VRAM quyết định tốc độ và chất lượng. |

### Điều kiện dữ liệu và quyền riêng tư

- “Miễn phí” chỉ có nghĩa là model/plan có giá $0 trong giới hạn và điều kiện đã nêu; không phải quota vô hạn.
- Google AI Studio Free Tier có điều khoản xử lý dữ liệu khác Paid Tier. Không dùng Free Tier cho tài liệu riêng tư, bí mật hoặc dữ liệu cá nhân không được phép gửi ra ngoài.
- Với OpenRouter, chỉ chọn model đang hiển thị giá input/output $0. `openrouter/free` là bộ định tuyến động nên model được chọn có thể thay đổi giữa các yêu cầu.
- Cloudflare Workers AI có thể bị tính phí nếu bạn dùng plan trả phí hoặc cấu hình dịch vụ khác ngoài Workers Free.
- Ollama là lựa chọn local; tải model có thể cần dung lượng lưu trữ lớn.

## B. Nhóm API trả phí

| Nhà cung cấp | Model gợi ý mặc định | Ghi chú |
|---|---|---|
| Anthropic Claude API | `claude-sonnet-5-5` | API tính phí riêng; gói Claude trên web không mặc nhiên bao gồm API usage. Có thể tải danh sách model từ API. |
| OpenAI API | `gpt-6.2-sol` | API billing riêng; ChatGPT Free/Plus không bao gồm API usage. Dùng Responses API, `store=false`, reasoning high; không gửi temperature/top_p cho GPT-6.2-Sol. |
| xAI Grok API | `grok-4.7` | API tính phí theo usage. Ứng dụng dùng Responses API theo khuyến nghị hiện tại của xAI; request đặt `store=false`, reasoning effort high, temperature 0.7 và top_p 0.95. |
| Google Gemini Paid API | `gemini-3.1-pro-preview` | Chi phí phụ thuộc model, token, project billing và tùy chọn API. |

Ứng dụng yêu cầu người dùng xác nhận trước khi gọi nhánh API trả phí. Xác nhận này không thay thế việc kiểm tra bảng giá, credit và ngân sách trên Dashboard của nhà cung cấp.

## C. Model ID hiện được cấu hình trong ứng dụng

### Free
- Gemini: whitelist `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`.
- OpenRouter: `openrouter/free` hoặc `*:free`.
- Cloudflare: `@cf/google/gemma-4-26b-a4b-it`.
- Cohere Trial: `command-a-plus-05-2026`.
- Ollama: nhập/chọn model đã cài trên máy; mặc định gợi ý `qwen2.5:7b`.

### Paid
- Gemini Paid: model lấy động từ API; mặc định gợi ý `gemini-3.1-pro-preview`.
- Claude: danh sách model lấy động từ API; mặc định gợi ý `claude-sonnet-5-5`.
- OpenAI: danh sách model lấy động từ API; mặc định gợi ý `gpt-6.2-sol`.
- Grok: danh sách model lấy động từ API; mặc định gợi ý `grok-4.7`; gọi qua Responses API.

## D. Tài liệu chính thức

- Gemini pricing: https://ai.google.dev/gemini-api/docs/pricing
- Gemini models: https://ai.google.dev/gemini-api/docs/models
- Google AI Studio API keys: https://aistudio.google.com/api-keys
- OpenRouter free models: https://openrouter.ai/collections/free-models/
- OpenRouter free router: https://openrouter.ai/openrouter/free
- OpenRouter pricing: https://openrouter.ai/pricing
- Cloudflare Workers AI pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Cloudflare Workers AI models: https://developers.cloudflare.com/workers-ai/models/
- Cohere Command A+: https://docs.cohere.com/docs/command-a-plus
- Cohere rate limits: https://docs.cohere.com/docs/rate-limits
- Ollama: https://ollama.com/
- Anthropic model deprecations: https://docs.anthropic.com/en/docs/about-claude/model-deprecations
- Anthropic API parameter deprecations: https://docs.anthropic.com/en/docs/about-claude/model-deprecations
- OpenAI API models: https://developers.openai.com/api/docs/models
- OpenAI Responses API: https://developers.openai.com/api/docs/guides/text?api-mode=responses
- GPT-6.2 migration: https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6.2-sol
- xAI models: https://docs.x.ai/developers/models
- xAI Responses API: https://docs.x.ai/developers/rest-api-reference/inference/responses
- xAI Grok 4.7 guide: https://docs.x.ai/developers/grok-4-7

**Quan trọng:** API key phải do người dùng tự tạo. Không có key dùng chung trong phần mềm. Trước khi dịch hàng nghìn chuỗi, kiểm tra model, quota, giá, chính sách lưu dữ liệu và giới hạn khu vực trên trang chính thức.


Model catalog reviewed: 2026-11-26. Model IDs and pricing are snapshots; use provider APIs and official pricing pages to confirm availability, billing eligibility, quota, and current rates before large jobs.
