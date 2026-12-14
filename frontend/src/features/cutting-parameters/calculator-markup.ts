export const calculatorMarkup = `
  <div class="tabs" role="tablist" aria-label="Phương pháp gia công">
    <button type="button" id="tab-mill" role="tab" aria-controls="parameters" aria-selected="true" data-mode="mill">Phay</button>
    <button type="button" id="tab-drill" role="tab" aria-controls="parameters" aria-selected="false" tabindex="-1" data-mode="drill">Khoan</button>
    <button type="button" id="tab-tap" role="tab" aria-controls="parameters" aria-selected="false" tabindex="-1" data-mode="tap">Taro</button>
  </div>
  <div class="workspace">
    <section class="panel" id="parameters" role="tabpanel" aria-labelledby="tab-mill">
      <h2>Thông số đầu vào</h2>
      <form class="parameter-form">
        <div class="fields">
          <label class="wide">Vật liệu phôi<select id="work"></select></label>
          <label class="wide" data-modes="mill drill">Vật liệu dao<select id="tool"></select></label>
          <label>Hệ đơn vị
            <select id="unit"><option value="mm">mm</option><option value="inch">inch</option></select>
          </label>
          <label>Tốc độ tối đa (v/ph)
            <input id="max" type="number" min="1" step="1" value="8000" inputmode="numeric">
          </label>
          <div class="wide level">
            <label for="level">Mức cắt m</label>
            <output for="level" id="level-value">90%</output>
            <input id="level" type="range" min="50" max="120" value="90" step="1">
            <div class="level-ends"><span>50%</span><span>120%</span></div>
          </div>
        </div>
        <fieldset data-modes="mill">
          <legend>Thông số phay</legend>
          <div class="fields">
            <label>Đường kính dao D (<span data-unit>mm</span>)<input id="d" type="number" min="0" step="any" inputmode="decimal"></label>
            <label>Số me z
              <select id="teeth">
                <option>1</option><option>2</option><option>3</option>
                <option selected>4</option><option>5</option><option>6</option>
              </select>
            </label>
            <label class="wide">Kiểu phay<select id="mill-type"></select></label>
            <label>Chiều rộng ae (<span data-unit>mm</span>)<input id="ae" type="number" min="0" step="any" inputmode="decimal"></label>
            <label>Chiều sâu ap (<span data-unit>mm</span>)<input id="ap" type="number" min="0" step="any" inputmode="decimal"></label>
            <label class="wide">Chiều dài dao thò ra L (<span data-unit>mm</span>)<input id="length" type="number" min="0" step="any" inputmode="decimal"></label>
          </div>
          <button id="suggest" class="secondary" type="button">Điền gợi ý ae, ap</button>
        </fieldset>
        <fieldset data-modes="drill" hidden>
          <legend>Thông số khoan</legend>
          <div class="fields">
            <label>Đường kính mũi khoan D (<span data-unit>mm</span>)<input id="drill-d" type="number" min="0" step="any" inputmode="decimal"></label>
            <label>Chiều sâu lỗ H (<span data-unit>mm</span>)<input id="depth" type="number" min="0" step="any" inputmode="decimal"></label>
          </div>
        </fieldset>
        <fieldset data-modes="tap" hidden>
          <legend>Thông số taro</legend>
          <div class="fields">
            <label>Hệ ren<select id="system"></select></label>
            <label>Cỡ ren<select id="thread"></select></label>
            <label>Loại lỗ<select id="hole"><option value="through">Lỗ thông</option><option value="blind">Lỗ tịt</option></select></label>
            <label>Vật liệu taro<select id="tap-material"></select></label>
            <label class="wide">Kiểu taro<select id="tap-type"></select></label>
          </div>
        </fieldset>
      </form>
    </section>

    <section class="panel result-panel" aria-labelledby="result-heading">
      <h2 id="result-heading">Kết quả</h2>
      <div class="readouts" role="status" aria-atomic="true">
        <div class="readout">
          <span class="readout-label">Tốc độ trục chính <b>S</b></span>
          <strong id="speed">—</strong>
          <span>vòng/phút</span>
        </div>
        <div class="readout">
          <span class="readout-label">Tốc độ chạy dao <b>F</b></span>
          <strong id="feed">—</strong>
          <span id="feed-unit">mm/ph</span>
        </div>
      </div>
      <dl class="details" id="details"></dl>
      <div class="sample" id="sample" hidden>
        <h3>G-code mẫu</h3>
        <pre id="code"></pre>
        <p id="code-note" hidden>Điền tọa độ còn trống theo bản vẽ và cách gá đặt.</p>
      </div>
      <div class="warnings" aria-live="polite">
        <h3>Cảnh báo</h3>
        <ul id="warnings"></ul>
      </div>
      <button type="button" class="primary" id="copy">Chép kết quả</button>
      <p class="copy-status" id="copy-status" role="status" hidden></p>
      <label id="copy-fallback" hidden>Nội dung để sao chép
        <textarea id="copy-text" rows="5" readonly></textarea>
      </label>
    </section>
  </div>
  <p class="footer-note">Số liệu là giá trị khởi đầu tham khảo, ưu tiên catalog của hãng dao.</p>
`;
