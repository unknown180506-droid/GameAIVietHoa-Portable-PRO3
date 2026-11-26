GAME AI VIỆT HÓA — PORTABLE PRO 1.3.8
====================================

MỤC TIÊU
--------
Ứng dụng Windows hỗ trợ tìm tệp localization, dịch English/Japanese sang Vietnamese qua nhiều nhà cung cấp AI, bảo toàn cấu trúc và xuất gói Việt hóa riêng.

CHẠY BẢN PORTABLE CUỐI
----------------------
1. Giải nén toàn bộ ZIP phát hành.
2. Nhấp đúp GameAIVietHoa.exe.
3. Máy chủ local tự chạy và mở giao diện trong trình duyệt mặc định.
4. Giữ cửa sổ launcher mở trong khi sử dụng. Đóng cửa sổ launcher để dừng ứng dụng.
5. Chọn thư mục game, kiểm tra danh sách file, chọn AI/model, nhập API key của bạn và bắt đầu dịch.

GÓI ĐƯỢC GỬI TRONG LẦN PHÁT TRIỂN NÀY
--------------------------------------
Gói Source + Build không chứa EXE Windows đã biên dịch. Tạo EXE và ZIP Portable trên GitHub Actions (workflow Build Windows Portable EXE) hoặc trên Windows có .NET 10 SDK bằng BUILD_PORTABLE_EXE.bat (dùng BUILD_PORTABLE_PACKAGE.ps1 để ráp ZIP và manifest). Xem BUILD_EXE_STEP_BY_STEP.md để làm theo từng bước.
Người dùng cuối của ZIP phát hành không cần cài Python, Node hoặc .NET runtime. Windows PowerShell 5.1 được tích hợp sẵn trong Windows 10/11.

CẢI TIẾN NỀN TẢNG 1.3.2
-------------------------
- Sửa lỗi cache dịch: cùng một câu ở hai file khác nhau không còn dùng chung bản dịch từ ngữ cảnh khác.
- Checkpoint gắn với SHA-256 toàn bộ tệp nguồn và chữ ký cấu hình dịch (provider, model, ngôn ngữ, chế độ, temperature, glossary, context, batch size, placeholder và tùy chọn định dạng).
- Nếu đổi cấu hình dịch, kết quả cũ tự bị loại khỏi gói xuất; không trộn bản dịch tạo từ các model/ngữ cảnh khác nhau.
- Chỉ khôi phục checkpoint khi cả file nguồn và cấu hình dịch còn khớp; checkpoint cũ được đánh dấu và không được tự xuất như kết quả hợp lệ.
- Lưu checkpoint sau mỗi file; có lọc tên/đường dẫn, tạm dừng, tiếp tục, hủy sau lô hiện tại và xóa checkpoint của dự án.
- Báo cáo xuất ZIP có cấu hình dịch và số liệu theo file; không ghi API key vào báo cáo.
- Cập nhật danh mục model miễn phí và model trả phí; khóa whitelist Gemini Free Tier, OpenRouter :free, Cloudflare Free và Cohere Trial ở server.
- Model mặc định: Gemini 3.8 Flash, Claude Sonnet 5.5, OpenAI GPT-6.2 Sol, xAI Grok 4.7.
- OpenAI GPT-6.2-Sol chuyển sang Responses API; request `store=false`, reasoning high, bỏ temperature/top_p theo tài liệu model; timeout tối đa 15 phút.
- Grok 4.7 dùng Responses API; request `store=false`, reasoning high, sampling theo khuyến nghị của xAI; timeout tối đa 15 phút.
- Claude Sonnet 5.5: bỏ tham số temperature khỏi request vì API hiện hành đã loại bỏ tham số lấy mẫu này.
- Vô hiệu hóa trường độ sáng tạo khi provider/model sử dụng sampling mặc định hoặc cấu hình cố định, tránh gây hiểu nhầm rằng tham số có hiệu lực.
- Giữ UTF-8 BOM khi xử lý JSON; bảo toàn line ending PO khi ghi msgstr.
- QA parse lại cấu trúc JSON/XML; CSV/TSV kiểm tra dấu ngoặc kép, PO kiểm tra chuỗi msgstr cơ bản trước khi lưu checkpoint.
- ZIP xuất có Quality Report, manifest SHA-256 cho từng tệp đầu ra và chữ ký nguồn.

AI PROVIDERS
------------
Free/Trial/Local: Gemini Free Tier, OpenRouter Free, Cloudflare Workers AI free allocation, Cohere Trial, Ollama Local.
Paid API: Anthropic Claude, OpenAI, xAI Grok, Gemini Paid.
Không có API key dùng chung. API key chỉ được truyền trong phiên trang hiện tại, không được lưu vào ZIP, IndexedDB checkpoint hoặc báo cáo dịch.

TIÊU CHUẨN DỊCH
---------------
1. Chính xác ngữ nghĩa; bảo toàn chủ thể, đối tượng, quan hệ logic, phủ định, điều kiện, số lượng, thời gian và mức độ chắc chắn.
2. Không thêm, bớt, tóm tắt hoặc suy diễn dữ kiện không có trong nguồn.
3. Câu tiếng Việt đúng ngữ pháp, tự nhiên, hợp lý, phù hợp bối cảnh và giọng nhân vật.
4. Dịch đầy đủ và khớp từng mục; không tự gộp/tách ID, không bỏ câu ngắn hoặc tiếng đệm có ý nghĩa.
5. Xưng hô nhất quán theo quan hệ đã xác nhận; tiếng Nhật mơ hồ thì ưu tiên cách diễn đạt trung tính.
6. Tuân thủ glossary, tên riêng và thuật ngữ; không tự ý đổi tên.
7. Giữ nguyên placeholder, biến, mã điều khiển, thẻ định dạng, ID và cấu trúc dữ liệu.
8. Kiểm tra ID trùng/thiếu, bản dịch rỗng và placeholder sai; khi kiểm định thất bại, giữ chuỗi nguồn và ghi cảnh báo.

ENGINE / PHẠM VI
----------------
- RPG Maker MV/MZ: JSON trong data/ và www/data/; nhận diện hội thoại event phổ biến, lựa chọn và dữ liệu database.
- Unity: CSV/TSV, JSON, XML/RESX, PO, INI/Properties, TXT và YAML .asset dạng text với m_Localized.
- Godot: CSV/TSV, PO, JSON, XML và TXT dạng văn bản.
- Unreal: PO đã trích xuất.
- Ren'Py: TXT/PO đã trích xuất; chưa tự giải nén RPA.
- RPG Maker XP/VX/Ace: archive cần extractor tương thích phiên bản.

CHƯA GIẢI MÃ TRỰC TIẾP
----------------------
Unity .assets/.bundle nhị phân, Unreal .pak/.locres, Godot .pck, Ren'Py .rpa và RGSS archives. Ứng dụng nhận diện/ghi nhận nhóm tài nguyên này nhưng không tự trích xuất/đóng gói lại.

AN TOÀN
-------
- Máy chủ chỉ bind 127.0.0.1 và kiểm tra Host/Origin.
- Không ghi đè game gốc; kết quả được xuất ZIP riêng.
- Không gửi EXE, DLL hoặc archive nhị phân tới AI.
- Nội dung gửi tới dịch vụ cloud sẽ được nhà cung cấp xử lý theo chính sách dữ liệu của họ.
- Sao lưu game và thử bản dịch trên một bản sao trước khi thay file.

KIỂM THỬ
--------
Đã chạy kiểm tra cú pháp JavaScript và các smoke assertions (số lượng hiển thị tự động trong console) bằng Node; các test không gọi API thật.
Chưa xác thực Windows PowerShell 5.1, build .NET 10 win-x64, khởi chạy EXE trên Windows hoặc chất lượng bản dịch với tài khoản AI thật trong môi trường này.

DEVELOPER TEST
--------------
Có thể chạy `node tests/smoke.js` trên máy phát triển để kiểm tra placeholder, engine detection, PO multiline, JSON BOM, cache, tri thức dự án riêng, metadata CSV và semantic-risk QA. Node chỉ cần cho developer/test; người dùng cuối không cần Node.


CẢI TIẾN 1.3.3 — CONTEXT INTELLIGENCE & SEMANTIC QA
--------------------------------------------------
1. Project Knowledge có cấu trúc:
   - Tổng quan cốt truyện/thế giới và bối cảnh cảnh/chương đang dịch.
   - Hồ sơ nhân vật: tên, bí danh, giới tính (chỉ khi xác nhận), vai trò, cách tự xưng, phong cách và dữ kiện.
   - Ma trận xưng hô theo hướng người nói -> người nghe.
   - Tri thức được lưu riêng theo root + engine + fingerprint cấu trúc đường dẫn tệp; dự án mới dùng cấu hình mặc định thay vì lấy nhầm hồ sơ dự án trước. Lưu ý: hai bản game khác nhau có cấu trúc đường dẫn giống hệt nhau vẫn có thể cần profile riêng thủ công ở phiên bản sau.
   - Gói xuất kèm _project_knowledge.json.

2. Context-aware translation:
   - Prompt nhận loại nội dung, người nói, người nghe và local_context khi CSV có metadata.
   - CSV hỗ trợ các cột speaker/character/actor, recipient/target, context/comment/notes, content_kind/type.
   - Không tự suy đoán người nói/người nghe khi nguồn không cung cấp.

3. Semantic-risk QA (heuristic, cần biên tập):
   - Đối chiếu số liệu và phần trăm.
   - Cảnh báo dấu hiệu thay đổi phủ định/khẳng định.
   - Cảnh báo có thể chưa áp dụng glossary.
   - Phát hiện chuỗi giống nguyên văn, bản dịch dài bất thường và dấu câu lời thoại.
   - Quality Report lưu mã lỗi, severity, nguồn, đích và vị trí tệp/ID.
   - Major/Critical cảnh báo trước khi xuất; trạng thái report ghi NEEDS_EDITOR_REVIEW.

4. Giới hạn quan trọng:
   - Semantic QA là heuristic, không phải chứng minh bản dịch đúng; có thể false positive và cần người biên tập duyệt.
   - Hồ sơ nhân vật chỉ ảnh hưởng prompt; tự động gắn speaker thực tế chỉ hoạt động khi CSV có metadata speaker/recipient.
   - 1.3.3 chưa có editor duyệt từng câu, reviewer model độc lập, OCR hoặc engine archive extractors.
   - ZIP source/build không đồng nghĩa đã có EXE biên dịch; cần build và kiểm tra trên Windows.


CẢI TIẾN 1.3.5 — BILINGUAL EDITOR & PERSISTENT TRANSLATION MEMORY

1. Trình biên tập song ngữ:
   - Hiển thị nguyên văn, bối cảnh, nhân vật, bản dịch và cảnh báo QA.
   - Tìm kiếm/lọc theo từ khóa, tệp và trạng thái; phân trang 40 câu.
   - Sửa từng câu, lưu nháp, duyệt hoặc từ chối.
   - Có thao tác duyệt/lưu hàng loạt trong trang đang hiển thị.

2. Translation Memory bền vững:
   - Lưu bằng IndexedDB trên máy, tách khỏi API key.
   - Chia theo dự án, ngôn ngữ, chế độ dịch, glossary, nhân vật và ngữ cảnh.
   - Chỉ bản dịch đã duyệt mới được tái sử dụng tự động.
   - Bản nháp mới không ghi đè bản dịch đã duyệt trước đó.
   - Có sao lưu/khôi phục JSON, chỉ nhận đúng project ID.
   - Đóng gói _translation_memory.json cùng bản Việt hóa.

3. Áp dụng sửa đổi:
   - Câu đã duyệt có thể được áp dụng lại vào đầu ra bằng bộ xử lý tệp gốc.
   - Bộ xử lý JSON/CSV/PO/XML tiếp tục thực hiện kiểm tra cấu trúc.
   - Với CSV có cột tiếng Việt đã điền, chỉ cập nhật khi có mục Translation Memory tương ứng đã duyệt.

LƯU Ý CHẤT LƯỢNG:
- Duyệt câu là quyết định biên tập của người dùng, không phải chứng minh tuyệt đối bản dịch chính xác.
- Bản nháp không được xem như nguồn dịch chuẩn.
- Reviewer AI độc lập dùng model thứ hai chưa được triển khai ở 1.3.5.
- Translation Memory đi theo project ID có fingerprint cấu trúc tệp; khi layout game thay đổi, hệ thống có thể coi đó là dự án mới.
- Gói Source + Build không đồng nghĩa EXE đã được build hoặc kiểm thử trên Windows.


CẢI TIẾN 1.3.5 — REVIEW WORKFLOW SAFETY & PERSISTENCE RELIABILITY
------------------------------------------------------------------
- Không cho xuất ZIP khi có bản dịch đã duyệt nhưng chưa được áp dụng vào đầu ra.
- Khi khôi phục checkpoint hoặc nhập bản sao lưu Translation Memory, đối chiếu bản duyệt; nếu bản đầu ra cũ hơn thì đánh dấu tệp cần áp dụng lại.
- Quality Report tách riêng số câu nháp, bị từ chối và lỗi dịch; không tuyên bố đã được người dùng duyệt toàn bộ nếu còn thay đổi chờ áp dụng.
- Nếu trình duyệt không ghi được IndexedDB/localStorage, trạng thái Translation Memory trong bộ nhớ được rollback để tránh hiển thị thành công giả.
- Bổ sung kiểm thử hồi quy cho việc khôi phục bản duyệt mới hơn và lỗi quota lưu trữ.

GIỚI HẠN CÒN LẠI SAU 1.3.5
-------------------------
- Reviewer AI độc lập dùng model thứ hai chưa được triển khai.
- Bilingual Editor hiện là trình biên tập câu theo dự án, chưa có diff nâng cao, đồng bộ cộng tác hoặc workflow nhiều cấp duyệt.
- Translation Memory phụ thuộc project fingerprint; đổi layout có thể cần migration thủ công.
- Semantic QA vẫn là heuristic; không có cảnh báo không đồng nghĩa bản dịch chính xác.
- Chưa có OCR, xem trước game, kiểm tra tràn chữ thực tế hoặc extractor/packer nhị phân hoàn chỉnh cho mọi engine.
- ZIP hiện tại là Source + Build, chưa phải EXE đã biên dịch/kiểm thử trên Windows.


CẢI TIẾN 1.3.6 — FIDELITY & TERMINOLOGY GUARDRAILS
--------------------------------------------------
1. Chính sách dịch có thứ tự ưu tiên rõ ràng:
   - Nguyên tác là căn cứ tối cao; không thêm, bớt, tóm tắt hoặc suy diễn.
   - Mỗi ID là một đơn vị riêng; không gộp/tách hoặc bỏ câu ngắn, câu lặp và tiếng đệm có ý nghĩa.
   - Tiếng Việt phải đúng ngữ pháp, tự nhiên; không dịch máy móc từng từ.
   - Thuật ngữ phải nhất quán; Termbase có dạng thuật ngữ nguồn = bản dịch chuẩn.
   - Protected Terms và tên trong Character Bible phải giữ nguyên chính tả khi xuất hiện trong nguồn; không tự chèn khi nguồn không có.

2. Protected Names & Terms:
   - Có danh sách riêng, mỗi dòng một tên riêng/thuật ngữ phải giữ nguyên nguyên dạng.
   - Tên nhân vật và bí danh trong Character Bible được tự động đưa vào danh sách bảo vệ.
   - Danh sách được lưu theo dự án, đưa vào prompt, Translation Memory key, cấu hình checkpoint và gói xuất.
   - Nếu nguồn có tên/thuật ngữ bảo vệ nhưng đích làm mất hoặc đổi dạng, QA tạo PROTECTED_TERM_MISSING.
   - Nếu đích tự thêm tên/thuật ngữ bảo vệ không có trong nguồn, QA tạo PROTECTED_TERM_ADDED.

3. Nâng cấp QA và độ bao phủ:
   - Termbase matching tránh khớp nhầm một từ con nằm trong từ dài hơn tiếng Anh.
   - Đối chiếu số liệu, dấu hiệu phủ định, termbase, tên riêng, câu chưa dịch và độ dài bất thường.
   - Mỗi tệp ghi số đoạn nguồn, số đoạn dịch, số đoạn giữ nguyên do lỗi và số đoạn chưa xử lý.
   - Mục PO plural chưa hỗ trợ vẫn được giữ nguyên và ghi cảnh báo/coverage; không bị bỏ qua âm thầm.
   - Gói ZIP có _protected_terms.txt, project knowledge, Translation Memory, Quality Report và manifest.

4. Giới hạn chất lượng:
   - QA bảo vệ tên/thuật ngữ và đối chiếu cấu trúc là kiểm tra tự động; không thể chứng minh toàn bộ sắc thái/hàm ý hoặc phát hiện mọi nội dung AI tự thêm.
   - Không có cảnh báo không đồng nghĩa bản dịch chính xác. Các câu quan trọng vẫn cần người biên tập đối chiếu nguyên tác và ngữ cảnh.
   - PO plural còn được bảo toàn nhưng chưa dịch tự động.
   - Reviewer AI độc lập, benchmark có tham chiếu chuyên gia, OCR, preview và kiểm tra tràn chữ chưa nằm trong 1.3.6.

5. Kiểm thử:
   - 106 smoke assertions offline đạt; không gọi API thật.
   - Đã kiểm tra cú pháp JavaScript và tham chiếu ID tĩnh.
   - Windows PowerShell, build EXE và chạy thử trên máy Windows vẫn cần nghiệm thu riêng.


CẢI TIẾN 1.3.8 — INDEPENDENT AI REVIEWER & EVIDENCE-BASED QA
-----------------------------------------------------------
1. AI Reviewer độc lập (tùy chọn):
   - Cấu hình riêng provider, model, API key và account ID; không tự dùng chung cấu hình AI dịch.
   - Có thể chạy tự động sau dịch hoặc kiểm định thủ công tối đa 40 dòng đang hiển thị trong Bilingual Editor.
   - Reviewer nhận nguyên tác, bản dịch nháp, loại nội dung, speaker/recipient/context, tri thức dự án, Termbase và Protected Terms.
   - Reviewer không được phép sửa đầu ra, tự duyệt hoặc ghi bản đề xuất vào Translation Memory.
   - Muốn sử dụng reviewer, chọn provider/model khác với model dịch. Nên ưu tiên model family hoặc nhà cung cấp khác khi có thể; hai model ID khác nhau không bảo đảm dữ liệu huấn luyện độc lập.

2. Kiểm định có bằng chứng:
   - Mỗi issue phải trích ít nhất một đoạn chính xác tồn tại trong nguyên tác hoặc bản dịch nháp.
   - Thiếu ID, trùng ID, verdict sai, cấu trúc issue sai hoặc bằng chứng không tồn tại sẽ kích hoạt tối đa 3 lần thử lại.
   - Hết số lần thử lại, trạng thái là UNAVAILABLE, không được coi là PASS.
   - Reviewer PASS chỉ có nghĩa là model không phát hiện lỗi cụ thể; không chứng minh bản dịch hoàn hảo.

3. Bảo vệ đề xuất sửa:
   - Đề xuất reviewer chỉ hiển thị như phương án tham khảo.
   - Đề xuất làm mất placeholder, tên riêng/Protected Terms hoặc vi phạm Termbase đã duyệt sẽ bị loại bỏ.
   - Khi người dùng sửa nội dung sau kiểm định, trạng thái reviewer chuyển STALE và phải kiểm tra lại.
   - Người dùng vẫn phải tự quyết định áp dụng, biên tập và duyệt; chỉ bản được duyệt mới có thể trở thành Translation Memory chuẩn.

4. Báo cáo:
   - Quality Report ghi số câu reviewer PASS, cần xem lại, không chắc chắn, không kiểm định được và chi tiết issue/bằng chứng.
   - Lưu provider/model, không lưu API key.
   - Reviewer có thể làm phát sinh quota hoặc chi phí bổ sung; provider trả phí yêu cầu xác nhận riêng.

GIỚI HẠN 1.3.8
--------------
- Reviewer là một ý kiến AI thứ hai, không phải trọng tài tuyệt đối. Bằng chứng kiểm tra tính tồn tại của trích đoạn, không chứng minh cách diễn giải của reviewer là đúng.
- Semantic QA vẫn là heuristic; cần biên tập viên đối chiếu nguyên tác.
- Chưa có OCR, preview trong game, kiểm tra tràn chữ bằng kích thước pixel hoặc bộ giải mã archive nhị phân đầy đủ.
- Gói hiện tại là Source + Build; EXE cần được build và kiểm thử trên Windows trước khi phát hành.

CẢI TIẾN 1.3.8 — GITHUB WINDOWS BUILD & RELEASE
------------------------------------------------
- GitHub Actions chạy trên Windows runner với .NET 10 SDK và Node.js 22.
- CI chạy kiểm tra cú pháp JavaScript, smoke tests offline và kiểm tra cấu hình build.
- Publish launcher win-x64 self-contained single-file; xác minh PE/MZ trước khi đóng gói.
- Kiểm tra ZIP sau khi tạo, bảo đảm EXE, server, giao diện web và manifest có mặt.
- Artifact gồm ZIP Portable và SHA256SUMS.txt.
- Chạy workflow thủ công tạo artifact thử nghiệm; push tag v1.3.8 tạo GitHub Release tự động.
- Job build chỉ có quyền contents:read; job release riêng có contents:write.
- Chưa ký Authenticode; SmartScreen có thể cảnh báo Unknown Publisher.
- Build cần được chạy và kiểm thử trên Windows trước khi coi là bản phát hành hoàn chỉnh.
