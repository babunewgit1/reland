/* Deal Details page: when the visitor came from the Reserve page (?from=reserve),
   the Similar section shows other Reserve deals, 3 at a time, with a Load More button. */
(() => {
   "use strict";

   const params = new URLSearchParams(location.search);
   if (params.get("from") !== "reserve") return;

   // Same Bubble Data API and Reserve rules as the Reserve page (script.js)
   const apiUrl = "https://operators-dashboard.bubbleapps.io/api/1.1/obj/FlightLeg";
   // Card icons hosted in the Jettly Webflow Assets
   const icons = {
      "airplane.png": "https://cdn.prod.website-files.com/6713759f858863c516dbaa19/6b12d2ce616a64584ac5d392_airplane.png",
      "calendar.png": "https://cdn.prod.website-files.com/6713759f858863c516dbaa19/6b12d2cf2609f301071201f2_calendar.png",
      "plane.svg": "https://cdn.prod.website-files.com/6713759f858863c516dbaa19/6b12d2cf24193d668331845f_plane.svg",
      "user.png": "https://cdn.prod.website-files.com/6713759f858863c516dbaa19/6b12d2d02774a5f6a6d3be2d_user.png",
   };
   const dealDetailsUrl = "/deal-details?deal_id=";
   const pageSize = 3;
   const hiddenStatuses = ["Cancelled", "Expired", "Sold Out", "Draft", "Reserved"];
   const currentDealId = (params.get("deal_id") || "").trim();

   const cardMarkup = `
   <article class="deal-card">
      <a class="deal-card__link" href="#"></a>
      <div class="deal-card__media">
         <div class="deal-card__track"></div>
         <span class="deal-card__badge">Member Complimentary</span>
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

         <div class="deal-card__note">
            <span class="deal-card__note-icon"><img src="${icons["user.png"]}" alt="" width="20" height="20" /></span>
            <p>
               <strong>Flight charge: $0 for eligible members</strong>
               <span>Only on authorized inventory. Fees/taxes may apply</span>
            </p>
         </div>

         <span class="deal-card__button">View Membership Eligibility</span>
      </div>
   </article>`;

   const getText = (value) =>
      value === undefined || value === null ? "" : String(value).trim();

   // ICAO first, then IATA, then FAA
   const getAirportCode = (deal, side) =>
      ["icao", "iata", "faa"]
         .map((type) => getText(deal[`mobile_app_${side}_airport_${type}_code_text`]))
         .find(Boolean) ?? "";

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

   // "Est. 2 Hours 60 Minutes" -> "3h 0m"
   const formatDuration = (text) => {
      const value = getText(text);
      const hours = value.match(/(\d+)\s*Hour/i);
      const minutes = value.match(/(\d+)\s*Minute/i);
      if (!hours && !minutes) return "";
      const total = (hours ? +hours[1] * 60 : 0) + (minutes ? +minutes[1] : 0);
      return `${Math.floor(total / 60)}h ${total % 60}m`;
   };

   // Midnight UTC = FLEXIBLE (date only), otherwise EXACT (date + time in departure timezone)
   const isFlexibleDate = (date) => date.getUTCHours() === 0 && date.getUTCMinutes() === 0;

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
      if (!getText(deal.date_date)) return null;
      const date = new Date(deal.date_date);
      return Number.isNaN(date.getTime()) ? null : date;
   };

   // "Heavy" + 12 -> "Heavy jet   |   Up to 12 passengers"
   const formatSpecs = (deal) => {
      const aircraftClass = getText(deal.app_aircraft_class_name_text);
      const pax = getText(deal.pax1_number);
      return [aircraftClass && `${aircraftClass} jet`, pax && `Up to ${pax} passengers`]
         .filter(Boolean)
         .join("   |   ");
   };

   const getDealImages = (deal) => [
      ...new Set((deal.app_aircraft_exterior_images_list_text ?? []).map(getText).filter(Boolean)),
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
      wrapper.innerHTML = cardMarkup;
      const card = wrapper.firstElementChild;

      const date = getDealDate(deal);
      const flexible = date ? isFlexibleDate(date) : false;
      const aircraft = getText(deal.app_aircraft_type_text);

      const fields = {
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
      };

      // Missing value = blank / hidden element
      const rows = { dateRow: Boolean(date), aircraftRow: Boolean(aircraft) };

      card.querySelectorAll("[data-field]").forEach((element) => {
         const name = element.dataset.field;
         if (name in rows) {
            element.hidden = !rows[name];
            return;
         }
         element.textContent = fields[name];
         element.hidden = !fields[name];
      });

      const id = getText(deal._id);
      const link = card.querySelector(".deal-card__link");
      if (id) {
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

   const constraint = (key, type, value) => ({ key, constraint_type: type, value });

   // Reserve flights only, upcoming, without the deal that is open on this page
   const getConstraints = () => {
      const list = [
         constraint("App Source", "equals", "AVIA"),
         constraint("app_avia_leg_price_number", "greater than", 0),
         constraint("app_avia_leg_price_number", "less than", 10000),
         constraint("flight_leg_status_option_flight_leg_status", "not in", hiddenStatuses),
         constraint("Date", "greater than", new Date().toISOString()),
      ];
      if (currentDealId) list.push(constraint("_id", "not equal", currentDealId));
      return list;
   };

   const init = () => {
      // Section built by the Deal Details page itself
      const root = document.getElementById("jettly-deals") || document.querySelector(".jd-container");
      if (!root) return;

      const heading = root.querySelector(".jd-heading h2");
      if (heading) heading.innerHTML = "SIMILAR <strong>FLIGHTS DEALS</strong>";

      // Hide the page's own deal list, it is replaced by Reserve deals
      root.classList.add("is-reserve");
      ["#jd-grid", "#jd-loading", "#jd-error"].forEach((selector) => {
         const element = root.querySelector(selector);
         if (element) element.style.display = "none";
      });

      const section = document.createElement("div");
      section.className = "reserve-similar";
      section.innerHTML = `
         <div class="reserve-similar__grid"></div>
         <p class="reserve-similar__state" role="status" hidden></p>
         <button class="reserve-similar__more" type="button" hidden>Load More</button>`;

      const anchor = root.querySelector("#jd-grid") || heading?.parentElement;
      if (anchor) anchor.after(section);
      else root.append(section);

      const grid = section.querySelector(".reserve-similar__grid");
      const state = section.querySelector(".reserve-similar__state");
      const moreButton = section.querySelector(".reserve-similar__more");
      const moreLabel = moreButton.textContent;
      const constraints = JSON.stringify(getConstraints());
      let cursor = 0;
      let loading = false;

      const setState = (text) => {
         state.textContent = text;
         state.hidden = !text;
      };

      const fetchDeals = () => {
         const query = new URLSearchParams({
            constraints,
            sort_field: "Date",
            descending: "false",
            cursor,
            limit: pageSize,
         });
         const get = () =>
            fetch(`${apiUrl}?${query}`).then((response) => {
               if (!response.ok) throw new Error(`HTTP ${response.status}`);
               return response.json();
            });
         // The API sometimes drops a request, so try once more before giving up
         return get().catch(get);
      };

      const loadMore = () => {
         if (loading) return;
         loading = true;
         moreButton.disabled = true;
         moreButton.classList.add("is-loading");
         moreButton.textContent = "Loading…";
         if (!cursor) setState("Loading flight deals…");

         fetchDeals()
            .then((data) => {
               const response = data?.response ?? {};
               const deals = response.results ?? [];
               grid.append(...deals.map(createDealCard));
               cursor += deals.length;
               setState(cursor ? "" : "No similar Reserve deals available right now.");
               moreButton.hidden = !(Number(response.remaining) > 0) || !deals.length;
            })
            .catch((error) => {
               console.error("Unable to load Reserve deals:", error);
               setState("Unable to load flight deals. Please try again.");
               // Keep the button so the visitor can try again
               moreButton.hidden = false;
            })
            .finally(() => {
               loading = false;
               moreButton.disabled = false;
               moreButton.classList.remove("is-loading");
               moreButton.textContent = moreLabel;
            });
      };

      moreButton.addEventListener("click", loadMore);
      loadMore();
   };

   if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
   else init();
})();
