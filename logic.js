/* ===========================
   HARDENED NUMERIC PARSER
   =========================== */
function parseNum(val, row, col) {
  if (val === null || val === undefined || val === "") return null;
  
  let cleaned = String(val).trim().replace(/\s+/g, "");
  
  if (cleaned.match(/^-?\d+,\d+$/)) {
      cleaned = cleaned.replace(",", ".");
  }

  cleaned = cleaned.replace(/^-\./, "-0.").replace(/^\./, "0.");
  
  const num = parseFloat(cleaned);
  if (Number.isNaN(num)) {
    if (row < 2) console.warn(`❌ NaN detected in column '${col}'`, { raw: val, cleaned });
    return null;
  }
  return num;
}

/* ===========================
   CSV PROCESSING & CHARTS
   =========================== */
let csvFile = null; 

const csvInput = document.getElementById("csvInput");
const startDateInput = document.getElementById("startDateInput"); 
const endDateInput = document.getElementById("endDateInput"); 

// Trigger chart redraw when files or dates change
const triggerRedraw = () => { if (csvFile) readAndDrawCharts(); };

if (csvInput) {
  csvInput.addEventListener("change", e => {
    csvFile = e.target.files[0];
    triggerRedraw();
  });
}

if (startDateInput) startDateInput.addEventListener("input", triggerRedraw);
if (endDateInput) endDateInput.addEventListener("input", triggerRedraw);

function readAndDrawCharts() {
  if (!csvFile) return;

  console.group("📥 CSV IMPORT START");
  console.log("File:", csvFile.name, csvFile.size, "bytes");

  Papa.parse(csvFile, {
    header: true,
    skipEmptyLines: true,
    trimHeaders: true,
    complete: function(results) {
      let raw = results.data;

      console.log("📋 DETECTED HEADERS:", results.meta.fields);

      // Normalize headers & filter valid rows
      raw = raw.filter((r, index) => {
        const yearKey = Object.keys(r).find(k => {
          const normalized = k.replace(/\ufeff/g, "").trim().toLowerCase();
          return normalized === "year" || normalized === "ano" || normalized === "date";
        });

        if (!yearKey) return false;
        
        r.Year = r[yearKey];
        if (yearKey !== "Year") delete r[yearKey];

        const months = Object.keys(r).filter(k => k !== "Year");
        const hasValidData = months.some(m => parseNum(r[m], index, m) !== null);
        
        return hasValidData;
      });

      if (!raw.length) {
        console.error("❌ No valid rows after filtering");
        console.groupEnd();
        return;
      }

      // --- NEW PERIOD FILTER LOGIC ---
      // <input type="date"> returns "YYYY-MM-DD". We slice the first 4 characters to get the year.
      const startYear = (startDateInput && startDateInput.value) ? parseInt(startDateInput.value.slice(0, 4)) : null;
      const endYear = (endDateInput && endDateInput.value) ? parseInt(endDateInput.value.slice(0, 4)) : null;

      const filteredRows = raw.filter(r => {
        const rowYear = parseInt(r.Year);
        // If a start year is set and the row is older, drop it
        if (startYear !== null && rowYear < startYear) return false;
        // If an end year is set and the row is newer, drop it
        if (endYear !== null && rowYear > endYear) return false;
        
        return true; // Keep the row if it passes both checks (or if no dates are set)
      });

      console.log(`Rows after period filter (${startYear || 'Any'} to ${endYear || 'Any'}):`, filteredRows.length);
      // -------------------------------

      if (!filteredRows.length) {
          console.warn("⚠️ Date filter is too restrictive. No rows match this period.");
      }

      const years = filteredRows.map(r => r.Year);
      const months = filteredRows.length ? Object.keys(filteredRows[0]).filter(k => k !== "Year") : [];

      // Monthly series for line chart
      const monthlySeries = months.map(m => ({
        label: m,
        data: filteredRows.map((r, i) => parseNum(r[m], i, m)),
        fill: false
      }));

      // Annual average
      const annualAvg = filteredRows.map((r, i) => {
        const vals = months
          .map(m => parseNum(r[m], i, m))
          .filter(v => v != null);
        return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      });

      // Draw charts
      drawLineChart(years, monthlySeries);
      drawBarChart(years, filteredRows, months);
      drawAnnualChart(years, annualAvg);

      console.groupEnd();
    },
    error(err) {
      console.error("🔥 PapaParse error:", err);
    }
  });
}

/* ===========================
   CHART FUNCTIONS
   =========================== */
let chart1Instance, chart2Instance, chart3Instance;

function drawLineChart(labels, series) {
  if (chart1Instance) chart1Instance.destroy();
  const canvas = document.getElementById("chart1");
  if (!canvas) return;
  
  chart1Instance = new Chart(canvas, {
    type: "line",
    data: { labels, datasets: series },
    options: { responsive: true }
  });
}

function drawBarChart(labels, raw, months) {
  const datasets = months.map((m, mi) => ({
    label: m,
    data: raw.map((r, i) => parseNum(r[m], i, m)),
    backgroundColor: `hsl(${(mi * 360) / months.length}, 70%, 60%)`
  }));
  
  if (chart2Instance) chart2Instance.destroy();
  const canvas = document.getElementById("chart2");
  if (!canvas) return;

  chart2Instance = new Chart(canvas, {
    type: "bar",
    data: { labels, datasets },
    options: { responsive: true, scales: { x: { stacked: true }, y: { stacked: true } } }
  });
}

function drawAnnualChart(labels, data) {
  if (chart3Instance) chart3Instance.destroy();
  const canvas = document.getElementById("chart3");
  if (!canvas) return;

  chart3Instance = new Chart(canvas, {
    type: "line",
    data: { labels, datasets: [{ label: "Annual Avg", data, borderColor: "#007bff", tension: 0.4 }] },
    options: { responsive: true }
  });
}