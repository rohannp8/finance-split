# Smart Finance Splitter

A modern expense-splitting web app built with Vanilla JavaScript.

Track shared expenses, compute optimized settlements, view analytics, and convert currencies in real time.

## Features

- Add and manage group members
- Add expenses with multiple split methods:
  - Equal
  - Custom amount
  - Percentage
  - Shares
- Smart settlement engine to minimize payment transactions
- Mark settlements as paid and maintain payment history
- Search and filter expenses by category/text
- Analytics dashboard with Chart.js:
  - Category breakdown
  - Monthly spending
  - Top spenders leaderboard
- Currency converter integration:
  - Live conversion with free exchange-rate APIs
  - 30-minute local cache for rates
  - Base-currency normalization for stored expenses and analytics
  - Expense-level transparency showing original and converted values
- Local persistence using browser LocalStorage

## Tech Stack

- HTML5
- CSS3
- Vanilla JavaScript (IIFE modular architecture)
- Chart.js (CDN)
- Browser LocalStorage
- Optional local server via Python `http.server`

## Project Structure

- index.html - Main app shell and UI layout
- styles.css - Styling, responsive layout, animations
- app.js - Main controller and event wiring
- ui.js - Rendering and DOM interactions
- storage.js - LocalStorage persistence layer
- expenseManager.js - Expense validation and split logic
- settlementEngine.js - Debt balancing and settlement generation
- analytics.js - Charts and insights
- currencyConverter.js - Currency conversion + rate caching

## Getting Started

### 1. Open the project

Open this folder in VS Code:

`c:\Users\Rohan\Desktop\finance split`

### 2. Run on localhost (recommended)

From the project root, run:

```powershell
python -m http.server 8000
```

If you are using a virtual environment, use the venv Python executable:

```powershell
& "c:/Users/Rohan/Desktop/finance split/.venv/Scripts/python.exe" -m http.server 8000
```

### 3. Open in browser

Visit:

- http://127.0.0.1:8000/index.html

## Currency Conversion Notes

- Preferred/default currency and converter target are saved in settings.
- Base currency defaults to INR.
- If an expense is entered in a different currency:
  - It is converted to base currency before storing.
  - Original amount/currency and conversion rate are retained for display.
- Exchange rates are cached in LocalStorage for 30 minutes.
- Converter provider strategy:
  - Primary: exchangerate.host
  - Fallback: open.er-api.com
  - Fallback: frankfurter.app

## Data Storage

The app stores data in browser LocalStorage using these keys:

- fs_people
- fs_expenses
- fs_payments
- fs_settings
- fs_fx_rates_cache

## Known Notes

- All data is browser-local (no backend database).
- Clearing browser storage will remove app data.
- Currency rates depend on external API availability.

## License

For personal and educational use.
