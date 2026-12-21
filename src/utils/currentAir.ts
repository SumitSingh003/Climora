import axios from 'axios';

export function validAqi(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export async function currentAir(lat: number, lng: number) {
  try {
    const { data } = await axios.get(`/api/aqi/geo/${lat}/${lng}`, { timeout: 12000 });
    if (data?.status === 'ok' && validAqi(data.data?.aqi)) return data.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 429) throw error;
  }

  // The browser already uses Open-Meteo for the forecast at these coordinates.
  const { data } = await axios.get('https://air-quality-api.open-meteo.com/v1/air-quality', {
    params: { latitude: lat, longitude: lng,
      current: 'us_aqi,pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone' },
    timeout: 10000
  });
  const air = data?.current;
  if (!validAqi(air?.us_aqi)) throw new Error('No current AQI');
  return {
    aqi: air.us_aqi, isLocalEstimate: true,
    iaqi: {
      pm25: { v: air.pm2_5 }, pm10: { v: air.pm10 }, o3: { v: air.ozone },
      no2: { v: air.nitrogen_dioxide }, co: { v: air.carbon_monoxide },
      so2: { v: air.sulphur_dioxide }
    }
  };
}
