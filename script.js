const searchBar = document.querySelector(".search-bar");
const fields = [...searchBar.querySelectorAll(".search-field")];

const airportIndex = algoliasearch(
   "ZSPO7HB4MN",
   "2a3621a18dca4f1fb757e9ddaea72440",
).initIndex("Airports");

const openField = (field) => {
   fields.forEach((item) => item !== field && closeField(item));
   field.classList.add("is-open");
   field.querySelector("[aria-expanded]").setAttribute("aria-expanded", "true");
};

const closeField = (field) => {
   field.classList.remove("is-open");
   field
      .querySelector("[aria-expanded]")
      .setAttribute("aria-expanded", "false");
};

const clamp = (index, length) => Math.min(Math.max(index, 0), length - 1);

/* City / airport search */
const cityField = searchBar.querySelector(".search-field--city");
const cityInput = cityField.querySelector("#city");
const airportInput = cityField.querySelector("[name='airport']");
const cityHint = cityField.querySelector(".search-dropdown__hint");
const cityResults = cityField.querySelector(".search-dropdown__results");
const hintText = cityHint.textContent;
let activeResult = -1;

const setActiveResult = (index) => {
   activeResult = index;
   [...cityResults.children].forEach((item, i) =>
      item.classList.toggle("is-active", i === index),
   );
   cityResults.children[index]?.scrollIntoView({ block: "nearest" });
};

const airportIcon =
   "https://cdn.prod.website-files.com/6713759f858863c516dbaa19/6739f54808efbe5ead7a23c1_Screenshot_1-removebg-preview.avif";

const chooseAirport = (name) => {
   cityInput.value = name;
   airportInput.value = name;
   [...cityResults.children].forEach((item) =>
      item.classList.toggle("is-selected", item.dataset.name === name),
   );
   closeField(cityField);
};

const renderResults = (names = [], message = hintText) => {
   cityResults.replaceChildren(
      ...names.map((name) => {
         const item = document.createElement("li");
         const icon = document.createElement("img");
         const text = document.createElement("span");
         item.className = "search-result";
         item.classList.toggle("is-selected", name === airportInput.value);
         item.setAttribute("role", "option");
         item.dataset.name = name;
         icon.className = "search-result__icon";
         icon.src = airportIcon;
         icon.alt = "";
         text.className = "search-result__name";
         text.textContent = name;
         item.append(icon, text);
         item.addEventListener("click", () => chooseAirport(name));
         return item;
      }),
   );

   activeResult = -1;
   cityResults.hidden = !names.length;
   cityHint.hidden = names.length > 0;
   cityHint.textContent = message;
};

// Latitude / longitude of each airport name from Algolia, used for the distance search
const airportCoords = new Map();

const saveAirportCoords = (hit) => {
   const lat = Number.parseFloat(hit.Latitude);
   const lng = Number.parseFloat(hit.Longitude);
   if (hit["All Fields"] && Number.isFinite(lat) && Number.isFinite(lng))
      airportCoords.set(hit["All Fields"], { lat, lng });
};

// Coordinates for a name: from an earlier Algolia result, or a new lookup
// (typed text that was not picked from the list, or a reloaded page)
const findAirportCoords = (name) => {
   if (airportCoords.has(name)) return Promise.resolve(airportCoords.get(name));
   return airportIndex.search(name, { hitsPerPage: 1 }).then(({ hits }) => {
      if (!hits.length) return null;
      saveAirportCoords(hits[0]);
      return airportCoords.get(hits[0]["All Fields"]) ?? null;
   });
};

let searchTimer;
let latestQuery = "";

const searchAirports = () => {
   const query = cityInput.value.trim();
   latestQuery = query;
   clearTimeout(searchTimer);

   if (!query) {
      renderResults();
      return;
   }

   searchTimer = setTimeout(() => {
      airportIndex
         .search(query)
         .then(({ hits }) => {
            if (query !== latestQuery) return;
            hits.forEach(saveAirportCoords);
            const names = hits.map((hit) => hit["All Fields"]).filter(Boolean);
            renderResults(names, "No results found.");
         })
         .catch((error) => {
            console.error("Algolia search error:", error);
            if (query === latestQuery)
               renderResults([], "Error fetching results.");
         });
   }, 300);
};

cityInput.addEventListener("focus", () => openField(cityField));

cityField
   .querySelector(".search-field__control")
   .addEventListener("click", () => {
      cityInput.focus();
      openField(cityField);
   });

cityInput.addEventListener("input", () => {
   airportInput.value = "";
   cityField.classList.remove("has-error");
   openField(cityField);
   searchAirports();
});

cityInput.addEventListener("keydown", (event) => {
   const items = cityResults.children;

   if ((event.key === "ArrowDown" || event.key === "ArrowUp") && items.length) {
      event.preventDefault();
      setActiveResult(
         clamp(
            activeResult + (event.key === "ArrowDown" ? 1 : -1),
            items.length,
         ),
      );
   }

   if (event.key === "Enter" && activeResult > -1) {
      event.preventDefault();
      items[activeResult].click();
   }
});

/* Select dropdowns */
searchBar.querySelectorAll(".search-field--select").forEach((field) => {
   const toggle = field.querySelector(".search-field__control");
   const value = field.querySelector(".search-field__value");
   const input = field.querySelector("input[type='hidden']");
   const options = [...field.querySelectorAll(".search-option")];

   const choose = (option) => {
      options.forEach((item) => {
         item.classList.toggle("is-selected", item === option);
         item.setAttribute("aria-selected", item === option);
      });
      value.textContent = option.textContent;
      input.value = option.dataset.value;
      field.classList.add("has-value");
      closeField(field);
      toggle.focus();
   };

   toggle.addEventListener("click", () => {
      if (field.classList.contains("is-open")) closeField(field);
      else openField(field);
   });

   toggle.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      openField(field);
      (
         options.find((option) => option.classList.contains("is-selected")) ??
         options[0]
      ).focus();
   });

   options.forEach((option, index) => {
      option.addEventListener("click", () => choose(option));
      option.addEventListener("keydown", (event) => {
         if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            options[
               clamp(
                  index + (event.key === "ArrowDown" ? 1 : -1),
                  options.length,
               )
            ].focus();
         }

         if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            choose(option);
         }
      });
   });
});

/* Close on outside click, focus leaving the field, or Escape */
fields.forEach((field) => {
   field
      .querySelector(".search-dropdown")
      .addEventListener("mousedown", (event) => event.preventDefault());
   field.addEventListener("focusout", (event) => {
      if (!field.contains(event.relatedTarget)) closeField(field);
   });
});

document.addEventListener("click", (event) => {
   fields.forEach(
      (field) => !field.contains(event.target) && closeField(field),
   );
});

document.addEventListener("keydown", (event) => {
   const field = fields.find((item) => item.classList.contains("is-open"));
   if (event.key !== "Escape" || !field) return;
   closeField(field);
   field.querySelector("[aria-expanded]").focus();
});

/* Search reserve opportunities */
// Bubble Data API, same as the mobile app (Evans' Reserve flight query on Trello)
const apiUrl = "https://operators-dashboard.bubbleapps.io/api/1.1/obj/FlightLeg";
const submitButton = searchBar.querySelector(".search-bar__submit");
const submitLabel = submitButton.innerHTML;
const flexibilityDays = { "24-hours": 1, "2-3-days": 3, "1-week": 7 };
const defaultRadius = 1000; // "Not sure" or no distance picked
const milesPerDegree = 69;
const hiddenStatuses = ["Cancelled", "Expired", "Sold Out", "Draft", "Reserved"];

const constraint = (key, type, value) => ({ key, constraint_type: type, value });

// Square around the airport: radius in miles turned into degrees of latitude / longitude
const getBox = ({ lat, lng }, miles) => {
   const latDelta = miles / milesPerDegree;
   const lngDelta = miles / (milesPerDegree * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
   return {
      minLat: lat - latDelta,
      maxLat: lat + latDelta,
      minLng: Math.max(lng - lngDelta, -180),
      maxLng: Math.min(lng + lngDelta, 180),
   };
};

const getConstraints = (coords, miles, fromDate, toDate) => {
   const box = getBox(coords, miles);
   return [
      // Reserve flights only: AVIA legs priced above 0 and below 10k, still available
      constraint("App Source", "equals", "AVIA"),
      constraint("app_avia_leg_price_number", "greater than", 0),
      constraint("app_avia_leg_price_number", "less than", 10000),
      constraint("flight_leg_status_option_flight_leg_status", "not in", hiddenStatuses),
      // Departure date inside the flexibility window
      constraint("Date", "greater than", fromDate.toISOString()),
      constraint("Date", "less than", toDate.toISOString()),
      // Departure airport inside the distance square
      constraint("mobile_app_from_latitude_number", "greater than", box.minLat),
      constraint("mobile_app_from_latitude_number", "less than", box.maxLat),
      constraint("mobile_app_from_longitude_number", "greater than", box.minLng),
      constraint("mobile_app_from_longitude_number", "less than", box.maxLng),
   ];
};

const getToDate = (fromDate, flexibility) => {
   const toDate = new Date(fromDate);
   if (flexibility in flexibilityDays)
      toDate.setDate(toDate.getDate() + flexibilityDays[flexibility]);
   else toDate.setFullYear(toDate.getFullYear() + 1);
   return toDate;
};

/* Deal cards */
// Card icons hosted in the Jettly Webflow Assets
const icons = {
   "airplane.png": "https://cdn.prod.website-files.com/6713759f858863c516dbaa19/6b12d2ce616a64584ac5d392_airplane.png",
   "calendar.png": "https://cdn.prod.website-files.com/6713759f858863c516dbaa19/6b12d2cf2609f301071201f2_calendar.png",
   "plane.svg": "https://cdn.prod.website-files.com/6713759f858863c516dbaa19/6b12d2cf24193d668331845f_plane.svg",
   "user.png": "https://cdn.prod.website-files.com/6713759f858863c516dbaa19/6b12d2d02774a5f6a6d3be2d_user.png",
};
const results = document.querySelector(".reserve-results");
const resultsGrid = results.querySelector(".reserve-results__grid");
const resultsEmpty = results.querySelector(".reserve-results__empty");
const dealDetailsUrl = "/deal-details?deal_id=";

// Price rule from Trello: > 0 and < 10k = complimentary, >= 10k = paid, no price = request pricing
const complimentaryLimit = 10000;
const dealTypes = {
   member: { badge: "Member Complimentary", button: "View Membership Eligibility" },
   paid: { badge: "Paid Reserve Deal", button: "Book This Deal" },
   request: { badge: "", button: "Request Pricing" },
};

// Static markup only, deal data is filled in with textContent
const dealCardMarkup = `
   <article class="deal-card">
      <a class="deal-card__link" href="#"></a>
      <div class="deal-card__media">
         <div class="deal-card__track"></div>
         <span class="deal-card__badge" data-field="badge"></span>
         <button class="deal-card__arrow deal-card__arrow--prev" type="button" aria-label="Previous image"><span></span></button>
         <button class="deal-card__arrow deal-card__arrow--next" type="button" aria-label="Next image"><span></span></button>
         <span class="deal-card__counter"></span>
      </div>

      <div class="deal-card__body">
         <div class="deal-route">
            <div class="deal-route__end">
               <span class="deal-route__code" data-field="fromCode"></span>
               <span class="deal-route__city" data-field="fromCity"></span>
               <span class="deal-route__region" data-field="fromRegion"></span>
            </div>
            <div class="deal-route__middle">
               <span class="deal-route__duration" data-field="duration"></span>
               <span class="deal-route__path"><img src="${icons["airplane.png"]}" alt="" width="22" height="22" /></span>
            </div>
            <div class="deal-route__end deal-route__end--to">
               <span class="deal-route__code" data-field="toCode"></span>
               <span class="deal-route__city" data-field="toCity"></span>
               <span class="deal-route__region" data-field="toRegion"></span>
            </div>
         </div>

         <div class="deal-card__date" data-field="dateRow">
            <img src="${icons["calendar.png"]}" alt="" width="20" height="20" />
            <span data-field="date"></span>
            <span class="deal-card__flexible" data-field="dateType"></span>
         </div>

         <p class="deal-card__aircraft" data-field="aircraftRow">
            <img src="${icons["plane.svg"]}" alt="" width="18" height="16" />
            <span data-field="aircraft"></span>
         </p>

         <p class="deal-card__specs" data-field="specs"></p>

         <div class="deal-card__note" data-field="note">
            <span class="deal-card__note-icon"><img src="${icons["user.png"]}" alt="" width="20" height="20" /></span>
            <p>
               <strong>Flight charge: $0 for eligible members</strong>
               <span>Only on authorized inventory. Fees/taxes may apply</span>
            </p>
         </div>

         <p class="deal-card__price" data-field="priceRow">
            <strong data-field="price"></strong>
            <span>Reserve price (Live)</span>
         </p>

         <span class="deal-card__button" data-field="button"></span>
      </div>
   </article>
`;

const getText = (value) =>
   value === undefined || value === null ? "" : String(value).trim();

const getNumber = (value) => {
   const number = Number(value);
   return value === "" || value === null || Number.isNaN(number) ? null : number;
};

const getDealType = (price) => {
   if (!(price > 0)) return "request";
   return price < complimentaryLimit ? "member" : "paid";
};

// ICAO first, then IATA, then FAA
const getAirportCode = (deal, side) =>
   ["icao", "iata", "faa"]
      .map((type) => getText(deal[`mobile_app_${side}_airport_${type}_code_text`]))
      .find(Boolean) ?? "";

// "US" -> "United States"
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const getCountryName = (code) => {
   try {
      return countryNames.of(code) ?? code;
   } catch {
      return code;
   }
};

// State first, then country, else blank
const getRegion = (deal, side) => {
   const state = getText(deal[`app_${side}_state_code_text`]);
   if (state) return state;
   const country = getText(deal[`app_${side}_country_code_text`]);
   return country ? getCountryName(country) : "";
};

// "Est. 2 Hours 60 Minutes" -> "3h 0m", "Est. Unavailable" -> ""
const formatDuration = (text) => {
   const value = getText(text);
   const hours = value.match(/(\d+)\s*Hour/i);
   const minutes = value.match(/(\d+)\s*Minute/i);
   if (!hours && !minutes) return "";
   const total = (hours ? +hours[1] * 60 : 0) + (minutes ? +minutes[1] : 0);
   return `${Math.floor(total / 60)}h ${total % 60}m`;
};

// Midnight UTC = FLEXIBLE (date only), otherwise EXACT (date + time in departure timezone)
const isFlexibleDate = (date) =>
   date.getUTCHours() === 0 && date.getUTCMinutes() === 0;

const formatDealDate = (date, flexible, timeZone) => {
   const options = { weekday: "short", day: "numeric", month: "short" };
   if (flexible) options.timeZone = "UTC";
   else Object.assign(options, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

   const format = (zone) =>
      Object.fromEntries(
         new Intl.DateTimeFormat("en-GB", { ...options, ...zone })
            .formatToParts(date)
            .map(({ type, value }) => [type, value]),
      );

   let part;
   try {
      part = format(!flexible && timeZone ? { timeZone } : {});
   } catch {
      part = format({});
   }
   const day = `${part.weekday}, ${part.day} ${part.month}`;
   return flexible ? day : `${day}, ${part.hour}:${part.minute}`;
};

const getDealDate = (deal) => {
   const value = deal.date_date;
   if (value === undefined || value === null || value === "") return null;
   const date = new Date(value);
   return Number.isNaN(date.getTime()) ? null : date;
};

// Currency code first, else the code at the end of the formatted price ("23,700.00 CAD")
const getCurrency = (deal) =>
   getText(deal.app_currency_code_text) ||
   (getText(deal.app_formatted_price_text).match(/\b([A-Z]{3})$/) ?? [])[1] ||
   "";

const formatPrice = (price, currency) => {
   if (!(price > 0)) return "";
   try {
      return new Intl.NumberFormat("en-US", {
         style: currency ? "currency" : "decimal",
         currency: currency || undefined,
         maximumFractionDigits: 0,
      }).format(price);
   } catch {
      return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(price);
   }
};

// "Heavy" + 12 -> "Heavy jet   |   Up to 12 passengers"
const formatSpecs = (deal) => {
   const aircraftClass = getText(deal.app_aircraft_class_name_text);
   const pax = getText(deal.pax1_number);
   return [aircraftClass && `${aircraftClass} jet`, pax && `Up to ${pax} passengers`]
      .filter(Boolean)
      .join("   |   ");
};

// One slide per exterior image, duplicates removed
const getDealImages = (deal) => [
   ...new Set(
      (deal.app_aircraft_exterior_images_list_text ?? []).map(getText).filter(Boolean),
   ),
];

const setupGallery = (card, images) => {
   const track = card.querySelector(".deal-card__track");
   const counter = card.querySelector(".deal-card__counter");
   const arrows = card.querySelectorAll(".deal-card__arrow");
   const slides = images.map(() => {
      const slide = document.createElement("img");
      slide.alt = "";
      slide.decoding = "async";
      return slide;
   });
   let index = 0;

   // Load the current image and its neighbours so the next slide is ready
   const load = (i) => {
      const slide = slides[(i + slides.length) % slides.length];
      if (!slide.src) slide.src = images[slides.indexOf(slide)];
   };

   const show = () => {
      [index, index + 1, index - 1].forEach(load);
      track.style.transform = `translateX(-${index * 100}%)`;
      counter.textContent = `${index + 1}/${images.length}`;
   };

   track.append(...slides);
   counter.hidden = !images.length;
   arrows.forEach((arrow) => (arrow.hidden = images.length < 2));
   if (!images.length) return;

   arrows.forEach((arrow) =>
      arrow.addEventListener("click", () => {
         const step = arrow.classList.contains("deal-card__arrow--next") ? 1 : -1;
         index = (index + step + images.length) % images.length;
         show();
      }),
   );
   show();
};

const createDealCard = (deal) => {
   const wrapper = document.createElement("div");
   wrapper.innerHTML = dealCardMarkup;
   const card = wrapper.firstElementChild;

   const price = getNumber(deal.app_avia_leg_price_number);
   const type = getDealType(price);
   const date = getDealDate(deal);
   const flexible = date ? isFlexibleDate(date) : false;
   const aircraft = getText(deal.app_aircraft_type_text);
   const formattedPrice = type === "paid" ? formatPrice(price, getCurrency(deal)) : "";

   const fields = {
      badge: dealTypes[type].badge,
      fromCode: getAirportCode(deal, "from"),
      toCode: getAirportCode(deal, "to"),
      fromCity: getText(deal.app_from_city_text),
      toCity: getText(deal.app_to_city_text),
      fromRegion: getRegion(deal, "from"),
      toRegion: getRegion(deal, "to"),
      duration: formatDuration(deal.app_flight_duration_text),
      date: date ? formatDealDate(date, flexible, getText(deal.departure_timezone_text)) : "",
      dateType: date ? (flexible ? "Flexible" : "Exact") : "",
      aircraft,
      specs: formatSpecs(deal),
      price: formattedPrice,
      button: dealTypes[type].button,
   };

   // Rows that only show when their content exists
   const rows = {
      dateRow: Boolean(date),
      aircraftRow: Boolean(aircraft),
      note: type === "member",
      priceRow: Boolean(formattedPrice),
   };

   card.querySelectorAll("[data-field]").forEach((element) => {
      const name = element.dataset.field;
      if (name in rows) {
         element.hidden = !rows[name];
         return;
      }
      element.textContent = fields[name];
      element.hidden = !fields[name];
   });

   card.classList.add(`deal-card--${type}`);

   const id = getText(deal._id);
   const link = card.querySelector(".deal-card__link");
   if (id) {
      // from=reserve tells Deal Details to show Reserve deals in its Similar section
      link.href = `${dealDetailsUrl}${encodeURIComponent(id)}&from=reserve`;
      link.setAttribute(
         "aria-label",
         ["View deal", fields.fromCity, fields.toCity && `to ${fields.toCity}`]
            .filter(Boolean)
            .join(" "),
      );
   } else link.remove();

   setupGallery(card, getDealImages(deal));
   return card;
};

/* Pagination: the API returns one page at a time */
const pageSize = 6;
const pagination = document.createElement("nav");
pagination.className = "reserve-pagination";
pagination.setAttribute("aria-label", "Deal pages");
pagination.hidden = true;
resultsGrid.after(pagination);

// Orange spinner: a full block on a new search, a floating badge over the cards on a page change
const loader = document.createElement("div");
loader.className = "reserve-loader";
loader.setAttribute("role", "status");
loader.setAttribute("aria-live", "polite");
loader.hidden = true;
loader.innerHTML = `
   <span class="reserve-loader__spinner" aria-hidden="true"></span>
   <span class="reserve-loader__text">Finding your reserve opportunities…</span>
`;
resultsGrid.before(loader);

let lastSearch = null;
let currentPage = 1;
let isLoading = false;
let lastTotal = 0;

// 1 2 3 4 … 13 | 1 … 5 6 7 … 13 | 1 … 10 11 12 13
const getPageList = (page, total) => {
   if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
   if (page <= 3) return [1, 2, 3, 4, "…", total];
   if (page >= total - 2) return [1, "…", total - 3, total - 2, total - 1, total];
   return [1, "…", page - 1, page, page + 1, "…", total];
};

const createPageButton = (label, page, { current = false, disabled = false, name } = {}) => {
   const button = document.createElement("button");
   button.type = "button";
   button.className = "reserve-pagination__button";
   button.innerHTML = label;
   if (name) button.setAttribute("aria-label", name);
   if (current) {
      button.classList.add("is-current");
      button.setAttribute("aria-current", "page");
   }
   button.disabled = disabled || current;
   button.addEventListener("click", () => loadPage(page));
   return button;
};

const renderPagination = (totalCount) => {
   const totalPages = Math.ceil(totalCount / pageSize);
   pagination.hidden = totalPages < 2;
   if (totalPages < 2) return pagination.replaceChildren();

   const arrow = (direction) =>
      `<svg width="8" height="13" viewBox="0 0 8 13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${direction === "prev" ? "M6.5 1.5 1.5 6.5l5 5" : "M1.5 1.5l5 5-5 5"}"/></svg>`;

   const items = getPageList(currentPage, totalPages).map((page) => {
      if (page === "…") {
         const gap = document.createElement("span");
         gap.className = "reserve-pagination__gap";
         gap.textContent = "…";
         return gap;
      }
      return createPageButton(String(page), page, { current: page === currentPage });
   });

   pagination.replaceChildren(
      createPageButton(arrow("prev"), currentPage - 1, {
         disabled: currentPage === 1,
         name: "Previous page",
      }),
      ...items,
      createPageButton(arrow("next"), currentPage + 1, {
         disabled: currentPage === totalPages,
         name: "Next page",
      }),
   );
};

const renderDeals = (deals = [], totalCount = 0) => {
   resultsGrid.replaceChildren(...deals.map(createDealCard));
   resultsGrid.hidden = !deals.length;
   resultsEmpty.hidden = deals.length > 0;
   results.classList.toggle("has-cards", deals.length > 0);
   results.hidden = false;
   lastTotal = deals.length ? totalCount : 0;
   renderPagination(lastTotal);
   results.scrollIntoView({ behavior: "smooth", block: "start" });
};

const setLoading = (loading) => {
   isLoading = loading;
   submitButton.disabled = loading;
   submitButton.classList.toggle("is-loading", loading);
   if (loading) submitButton.textContent = "Searching…";
   else submitButton.innerHTML = submitLabel;
   results.classList.toggle("is-loading", loading);
   loader.hidden = !loading;
   if (!loading) return;

   pagination.querySelectorAll("button").forEach((button) => (button.disabled = true));
   // Show the results area straight away so the spinner is visible
   if (!results.classList.contains("has-cards")) {
      resultsEmpty.hidden = true;
      pagination.hidden = true;
   }
   results.hidden = false;
   results.scrollIntoView({ behavior: "smooth", block: "start" });
};

// Pages already loaded for the current search, and requests still on the way
let pageData = new Map();
let pageRequests = new Map();
let searchId = 0;

const fetchPage = (page) => {
   if (pageRequests.has(page)) return pageRequests.get(page);

   const id = searchId;
   const cursor = (page - 1) * pageSize;
   const params = new URLSearchParams({
      constraints: JSON.stringify(lastSearch.constraints),
      sort_field: "Date",
      descending: "false",
      // cursor = how many items to skip, limit = how many items to return
      cursor,
      limit: pageSize,
   });
   const get = () =>
      fetch(`${apiUrl}?${params}`).then((response) => {
         if (!response.ok) throw new Error(`HTTP ${response.status}`);
         return response.json();
      });

   // The API sometimes drops a request, so try once more before giving up
   const request = get()
      .catch(get)
      .then((data) => {
         const response = data?.response ?? {};
         const deals = response.results ?? [];
         const result = {
            deals,
            // Items before this page + this page + items after it
            total: cursor + deals.length + (Number(response.remaining) || 0),
         };
         if (id === searchId) pageData.set(page, result);
         return result;
      })
      .catch((error) => {
         // Forget failed requests so the page can be tried again
         if (id === searchId) pageRequests.delete(page);
         throw error;
      });

   pageRequests.set(page, request);
   return request;
};

// Load the next page in the background so "next" opens straight away
const prefetchPage = (page) => {
   if (page < 1 || page > Math.ceil(lastTotal / pageSize)) return;
   fetchPage(page).catch(() => {});
};

/* The search lives in the URL, so reload, back/forward and shared links show the same results */
const urlParams = ["city", "distance", "flexibility", "page"];
let searchInputs = null;

const writeUrl = (page, mode) => {
   if (!mode || !searchInputs) return;
   const url = new URL(location.href);
   const values = { ...searchInputs, page: page > 1 ? page : "" };
   urlParams.forEach((key) =>
      values[key] ? url.searchParams.set(key, values[key]) : url.searchParams.delete(key),
   );
   if (url.href === location.href) return;
   history[mode === "replace" ? "replaceState" : "pushState"]({ reserve: true }, "", url);
};

const clearUrl = () => {
   const url = new URL(location.href);
   urlParams.forEach((key) => url.searchParams.delete(key));
   if (url.href !== location.href) history.replaceState(null, "", url);
};

const readUrl = () => {
   const params = new URL(location.href).searchParams;
   const city = getText(params.get("city"));
   if (!city) return null;
   return {
      inputs: {
         city,
         distance: getText(params.get("distance")),
         flexibility: getText(params.get("flexibility")),
      },
      page: Math.max(1, Number.parseInt(params.get("page"), 10) || 1),
   };
};

// Put the saved values back into the search bar
const setSelectValue = (name, value) => {
   const input = searchBar.querySelector(`input[type='hidden'][name='${name}']`);
   const field = input?.closest(".search-field--select");
   if (!field) return;
   const options = [...field.querySelectorAll(".search-option")];
   const option = options.find((item) => item.dataset.value === value);
   options.forEach((item) => {
      item.classList.toggle("is-selected", item === option);
      item.setAttribute("aria-selected", item === option);
   });
   input.value = option ? value : "";
   field.classList.toggle("has-value", Boolean(option));
   const label = field.querySelector(".search-field__value");
   if (option) label.textContent = option.textContent.trim();
};

const restoreForm = ({ city, distance, flexibility }) => {
   cityInput.value = city;
   airportInput.value = city;
   setSelectValue("distance", distance);
   setSelectValue("flexibility", flexibility);
};

const showPage = (page, { deals, total }, historyMode) => {
   // A page past the end (old link) falls back to page 1
   if (!deals.length && page > 1 && total) return loadPage(1, "replace");
   currentPage = page;
   renderDeals(deals, total);
   // No results: drop the search from the URL so a reload opens a fresh page
   if (!deals.length) return clearUrl();
   writeUrl(page, historyMode);
   prefetchPage(page + 1);
};

let loadToken = 0;

const loadPage = (page, historyMode = "push") => {
   if (!lastSearch || isLoading) return;

   // Only the latest load may change the page; older ones are ignored
   const token = ++loadToken;

   if (pageData.has(page)) {
      setLoading(false);
      showPage(page, pageData.get(page), historyMode);
      return;
   }

   const isLatest = () => token === loadToken;
   setLoading(true);
   fetchPage(page)
      .then((result) => {
         if (!isLatest()) return;
         console.log("Reserve opportunities:", result);
         setLoading(false);
         showPage(page, result, historyMode);
      })
      .catch((error) => {
         if (!isLatest()) return;
         console.error("Reserve search error:", error);
         // A failed page change keeps the current cards; a failed search shows the empty state
         if (!pageData.size) renderDeals();
      })
      .finally(() => {
         if (!isLatest()) return;
         setLoading(false);
         // Re-enable the page buttons that setLoading disabled
         renderPagination(lastTotal);
      });
};

const startSearch = (inputs, page = 1, historyMode = "push") => {
   searchInputs = inputs;
   lastSearch = null;
   // A new search starts with an empty cache
   const id = ++searchId;
   pageData = new Map();
   pageRequests = new Map();
   // Clear the old results so the new search shows the full loading block
   resultsGrid.replaceChildren();
   resultsGrid.hidden = true;
   results.classList.remove("has-cards");
   setLoading(true);

   const miles = Number(inputs.distance) > 0 ? Number(inputs.distance) : defaultRadius;
   findAirportCoords(inputs.city)
      .catch((error) => {
         console.error("Airport lookup error:", error);
         return null;
      })
      .then((coords) => {
         if (id !== searchId) return;
         isLoading = false;
         if (!coords) {
            // No airport found for this text: show the empty state
            setLoading(false);
            renderDeals();
            clearUrl();
            return;
         }
         const fromDate = new Date();
         lastSearch = {
            constraints: getConstraints(coords, miles, fromDate, getToDate(fromDate, inputs.flexibility)),
         };
         loadPage(page, historyMode);
      });
};

const sameSearch = (a, b) =>
   Boolean(a && b) && ["city", "distance", "flexibility"].every((key) => a[key] === b[key]);

searchBar.addEventListener("submit", (event) => {
   event.preventDefault();

   const city = cityInput.value.trim();
   if (!city) {
      cityField.classList.add("has-error");
      cityInput.focus();
      return;
   }

   const { distance = "", flexibility = "" } = Object.fromEntries(new FormData(searchBar));
   startSearch({ city, distance, flexibility });
});

// Back / forward between pages or searches
window.addEventListener("popstate", () => {
   const saved = readUrl();
   if (!saved) {
      results.hidden = true;
      return;
   }
   restoreForm(saved.inputs);
   if (sameSearch(saved.inputs, searchInputs)) {
      isLoading = false;
      loadPage(saved.page, null);
   } else startSearch(saved.inputs, saved.page, null);
});

// Reload or shared link: run the saved search again
const savedSearch = readUrl();
if (savedSearch) {
   restoreForm(savedSearch.inputs);
   startSearch(savedSearch.inputs, savedSearch.page, null);
}
