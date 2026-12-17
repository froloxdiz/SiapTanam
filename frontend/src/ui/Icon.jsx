// Material Symbols (outlined, weight 400), the icon set of the Stitch design. Each icon is bundled as an SVG string,
// so the app works offline and only the icons listed here end up in the build. Add an icon: import it and list it below.
import i_eco from "@material-symbols/svg-400/outlined/eco.svg?raw";
import i_eco_fill from "@material-symbols/svg-400/outlined/eco-fill.svg?raw";
import i_home from "@material-symbols/svg-400/outlined/home.svg?raw";
import i_monitoring from "@material-symbols/svg-400/outlined/monitoring.svg?raw";
import i_monitoring_fill from "@material-symbols/svg-400/outlined/monitoring-fill.svg?raw";
import i_lightbulb from "@material-symbols/svg-400/outlined/lightbulb.svg?raw";
import i_lightbulb_fill from "@material-symbols/svg-400/outlined/lightbulb-fill.svg?raw";
import i_add from "@material-symbols/svg-400/outlined/add.svg?raw";
import i_arrow_back from "@material-symbols/svg-400/outlined/arrow_back.svg?raw";
import i_refresh from "@material-symbols/svg-400/outlined/refresh.svg?raw";
import i_water_drop from "@material-symbols/svg-400/outlined/water_drop.svg?raw";
import i_thermostat from "@material-symbols/svg-400/outlined/thermostat.svg?raw";
import i_science from "@material-symbols/svg-400/outlined/science.svg?raw";
import i_rainy from "@material-symbols/svg-400/outlined/rainy.svg?raw";
import i_device_thermostat from "@material-symbols/svg-400/outlined/device_thermostat.svg?raw";
import i_humidity_percentage from "@material-symbols/svg-400/outlined/humidity_percentage.svg?raw";
import i_sunny from "@material-symbols/svg-400/outlined/sunny.svg?raw";
import i_photo_camera from "@material-symbols/svg-400/outlined/photo_camera.svg?raw";
import i_photo_library from "@material-symbols/svg-400/outlined/photo_library.svg?raw";
import i_my_location from "@material-symbols/svg-400/outlined/my_location.svg?raw";
import i_check from "@material-symbols/svg-400/outlined/check.svg?raw";
import i_check_circle_fill from "@material-symbols/svg-400/outlined/check_circle-fill.svg?raw";
import i_info from "@material-symbols/svg-400/outlined/info.svg?raw";
import i_compost from "@material-symbols/svg-400/outlined/compost.svg?raw";
import i_verified from "@material-symbols/svg-400/outlined/verified.svg?raw";
import i_chevron_right from "@material-symbols/svg-400/outlined/chevron_right.svg?raw";
import i_wb_sunny from "@material-symbols/svg-400/outlined/wb_sunny.svg?raw";
import i_grass from "@material-symbols/svg-400/outlined/grass.svg?raw";
import i_straighten from "@material-symbols/svg-400/outlined/straighten.svg?raw";
import i_center_focus_strong from "@material-symbols/svg-400/outlined/center_focus_strong.svg?raw";
import i_sensors from "@material-symbols/svg-400/outlined/sensors.svg?raw";
import i_yard from "@material-symbols/svg-400/outlined/yard.svg?raw";
import i_schedule from "@material-symbols/svg-400/outlined/schedule.svg?raw";
import i_add_location_alt from "@material-symbols/svg-400/outlined/add_location_alt.svg?raw";
import i_lightbulb_2 from "@material-symbols/svg-400/outlined/lightbulb_2.svg?raw";
import i_rocket_launch from "@material-symbols/svg-400/outlined/rocket_launch.svg?raw";
import i_delete from "@material-symbols/svg-400/outlined/delete.svg?raw";
import i_keyboard_arrow_down from "@material-symbols/svg-400/outlined/keyboard_arrow_down.svg?raw";
import i_bolt from "@material-symbols/svg-400/outlined/bolt.svg?raw";
import i_warning from "@material-symbols/svg-400/outlined/warning.svg?raw";
import i_landscape from "@material-symbols/svg-400/outlined/landscape.svg?raw";
import i_error from "@material-symbols/svg-400/outlined/error.svg?raw";
import i_location_on from "@material-symbols/svg-400/outlined/location_on.svg?raw";

const ICONS = {
  "eco": i_eco,
  "eco-fill": i_eco_fill,
  "home": i_home,
  "monitoring": i_monitoring,
  "monitoring-fill": i_monitoring_fill,
  "lightbulb": i_lightbulb,
  "lightbulb-fill": i_lightbulb_fill,
  "add": i_add,
  "arrow_back": i_arrow_back,
  "refresh": i_refresh,
  "water_drop": i_water_drop,
  "thermostat": i_thermostat,
  "science": i_science,
  "rainy": i_rainy,
  "device_thermostat": i_device_thermostat,
  "humidity_percentage": i_humidity_percentage,
  "sunny": i_sunny,
  "photo_camera": i_photo_camera,
  "photo_library": i_photo_library,
  "my_location": i_my_location,
  "check": i_check,
  "check_circle-fill": i_check_circle_fill,
  "info": i_info,
  "compost": i_compost,
  "verified": i_verified,
  "chevron_right": i_chevron_right,
  "wb_sunny": i_wb_sunny,
  "grass": i_grass,
  "straighten": i_straighten,
  "center_focus_strong": i_center_focus_strong,
  "sensors": i_sensors,
  "yard": i_yard,
  "schedule": i_schedule,
  "add_location_alt": i_add_location_alt,
  "lightbulb_2": i_lightbulb_2,
  "rocket_launch": i_rocket_launch,
  "delete": i_delete,
  "keyboard_arrow_down": i_keyboard_arrow_down,
  "bolt": i_bolt,
  "warning": i_warning,
  "landscape": i_landscape,
  "error": i_error,
  "location_on": i_location_on,
};

// The files are 48 px with a fixed size; size them by font size (1em) and colour them with the text colour.
const html = Object.fromEntries(
  Object.entries(ICONS).map(([k, svg]) => [k, svg.replace(/ width="\d+" height="\d+"/, ' width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false"')])
);

// <Icon name="eco" filled className="text-[20px]" />. The size comes from the font size, as with the Stitch icon font.
export default function Icon({ name, filled = false, className = "" }) {
  const key = filled && html[`${name}-fill`] ? `${name}-fill` : name;
  if (import.meta.env.DEV && !html[key]) console.warn(`Icon "${key}" is not imported in src/ui/Icon.jsx`);
  return <span className={`inline-flex shrink-0 items-center leading-none ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html[key] ?? "" }} />;
}
