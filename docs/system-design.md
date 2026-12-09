# Sound of the City: system design

```mermaid
flowchart LR
  subgraph browser["Browser, no login"]
    planet["Pixel planet<br/>three.js"]
    world[("world.json<br/>in memory")]
    sound["Sound engine<br/>Tone.js"]
  end
  subgraph aws["AWS, us-east-1"]
    amplify["Amplify Gen 3<br/>Next.js app"]
    cdn["S3 + CloudFront<br/>world.json"]
    job["Update job<br/>Lambda, every 15 min"]
    agent["AI agent<br/>Bedrock"]
  end
  subgraph apis["Data APIs"]
    meteo["Open-Meteo<br/>weather + air quality"]
    transit["Transit APIs"]
    traffic["TomTom<br/>traffic"]
  end

  job -->|fetch| meteo
  job -->|fetch| transit
  job -->|fetch| traffic
  job -->|conditions| agent
  agent -->|sound recipe per place| job
  job -->|write| cdn

  planet -->|load page| amplify
  cdn -->|load once on page open| world
  planet -->|hover / click place id| world
  world -->|recipe| sound
```

## Update flow (every 15 minutes, no user involved)

1. The Lambda fetches weather, air quality, transit and traffic for every mapped place.
2. The AI agent reads each place's results and returns a sound recipe: mood, tempo, key, instruments, intensity.
3. The Lambda writes everything into one file, `world.json`, on S3 behind CloudFront.

## Listen flow (browser)

1. The page loads from Amplify.
2. `world.json` downloads once when the page opens.
3. Hover plays a quiet preview of that place's recipe. Click plays the full track. Neither makes a network call. Sun and moon come from local time.

## world.json

```json
{
  "toronto": {
    "weather": "light snow",
    "aqi": 22,
    "transit": "Line 1 delayed",
    "traffic": 0.7,
    "recipe": { "mood": "hushed", "tempo": 72, "key": "D minor", "instruments": ["pad", "bells"], "intensity": 0.4 }
  }
}
```

Each place id on the planet is a key in this file.
