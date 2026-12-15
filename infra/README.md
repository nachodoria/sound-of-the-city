# Infrastructure: the world data job

Every hour, at five past, EventBridge Scheduler runs a Lambda. The Lambda fetches the current weather and air quality for every place on the planet from Open-Meteo, and road traffic from TomTom, then writes them to `world.json` in a private S3 bucket. Each place keeps its last good value if a fetch fails, so a bad request never blanks part of the planet.

```
EventBridge Scheduler (cron, :05 every hour)
  └─> Lambda UpdateWorld (Node 24, arm64)
        ├─> Open-Meteo forecast API     (weather)
        ├─> Open-Meteo air quality API  (US + EU AQI, PM2.5, PM10, NO2, O3)
        ├─> TomTom traffic flow tiles   (congestion within 12 km of the centre)
        └─> S3  s3://<bucket>/world.json
```

The places come from `public/planet/data/cities.json`, the same list the planet uses. The file format is in `lambda/world-data/world.ts`.

## Run it locally (no AWS needed)

```bash
cd infra
npm install
npm run world:local   # real API calls, writes infra/.out/world.json
```

Traffic is skipped unless a TomTom key is in the environment: `TOMTOM_API_KEY=<your key> npm run world:local`. Each run uses 164 of the free monthly tiles.

## Traffic (TomTom)

For each place the Lambda downloads one TomTom traffic flow tile (`relative0` style, zoom 10, 512 px). The tile colours every major road by its speed against free-flow speed. The Lambda counts the road pixels of each colour within 12 km of the centre and writes `traffic` into `world.json`: `speedRatio` (1 means empty roads), `congestion` (share of road below 75% of free-flow speed), the share in each speed band, and `roadPixels`. A place whose tile has almost no coloured roads gets `traffic: null` (no TomTom coverage). If the key is missing, or TomTom fails, the run still writes weather and air; places keep their last traffic value, and its `time` shows how old it is.

Set up the key once:

1. Create a free account at https://developer.tomtom.com (no credit card), then copy the API key from the dashboard.
2. Store it in SSM Parameter Store as a SecureString. The Lambda reads it from there, so it is never in code, the template or the function settings:

```bash
aws ssm put-parameter --region us-east-1 --type SecureString --name /sound-of-the-city/tomtom-api-key --value '<your key>'
```

To rotate it, run the same command with `--overwrite`.

## Deploy

You need the AWS profile from the main README, signed in.

```bash
aws sso login --profile sound-of-the-city
cd infra
export AWS_PROFILE=sound-of-the-city
npx cdk bootstrap        # once per account and region
npm run synth            # check the template
npm run diff             # see what will change
npm run deploy
```

The stack keeps the S3 bucket private. Browsers read the file through a CloudFront distribution with origin access control: https://dpx5vtpk0k5pa.cloudfront.net/world.json (the `WorldDataUrl` output). The app uses that URL by default, in `app/page.tsx`, so local dev and every Amplify environment get live data with no setup.

To point the app at another copy, set `NEXT_PUBLIC_WORLD_DATA_URL` in `.env.local` (see `.env.example`). `NEXT_PUBLIC_*` values are built into the page, so set it before `npm run dev` or a build. If the stack is ever recreated, the CloudFront domain changes: update the default in `app/page.tsx` to match.

To run the job right away instead of waiting for the hour, use the function name the deploy printed:

```bash
aws lambda invoke --function-name <FunctionName> /dev/stdout
aws s3 cp s3://<BucketName>/world.json - | head -c 600
```

## Today's Tone (Bedrock, once a day)

A second Lambda, `DailyTone`, runs once a day at 12:10 UTC, just after the hourly run. It has no URL: only the schedule can start it, and the schedule never retries.

```
EventBridge Scheduler (cron, 12:10 UTC daily, no retries)
  └─> Lambda DailyTone (Node 24, arm64)
        ├─> S3 world.json + yesterday's tone.json
        ├─> Open-Meteo past 48 h for every place      (rank.ts: who changed most, in plain code)
        ├─> Bedrock Converse, Nova 2 Lite              (one request for the top two cities)
        └─> S3  s3://<bucket>/tone.json                (served by the same CloudFront, output ToneUrl)
```

1. Every city gets a score from its last 48 hours: the sky changed (clear → rain), first rain or snow, storms, a big temperature swing since this time yesterday, a jump in wind, unhealthy air. The facts behind the score are written in code, so the model only puts them into words.
2. The top two are picked, skipping yesterday's cities and never two from the same country.
3. One Converse request gets both briefs (live conditions, City DNA from `lambda/daily-tone/city-dna.json`, the facts) and must answer through the `submit_tone` tool. Each answer is checked and clamped (`direction.ts`); a rejected one gets one more turn, so a run is at most two requests.
4. `tone.json` holds a title, one line of notes, up to three facts and gentle nudges to the song for each city. The app features the two cities under its title, shows the note in the panel and applies the nudges after live data and City DNA. If the file is missing or more than 36 hours old, the app shows no Tone. If a run fails, yesterday's file stays.

Try it on this machine:

```bash
npm run tone:local -- --dry                                                 # rank and pick only: no Bedrock, no AWS
AWS_PROFILE=sound-of-the-city AWS_REGION=us-east-1 npm run tone:local      # one real request, writes .out/tone.json
```

To see a local file in the app, copy `.out/tone.json` to the app's `public/tone.json` and set `NEXT_PUBLIC_TONE_URL=/tone.json` in `.env.local`. To run the deployed job right away: `aws lambda invoke --function-name <ToneFunctionName> /dev/stdout`. After changing `components/soundscape/cityDna.ts`, regenerate the agent's copy from the repo root with `node scripts/sound/export-city-dna.mjs`.

## Limits and cost

- **Open-Meteo:** free, with no key, for non-commercial use only. It allows under 10,000 calls a day, 5,000 an hour and 600 a minute, and each place counts as a call. One run is 164 × 2 = 328 calls, so hourly runs come to about 7,900 a day. Don't schedule it more often than hourly.
- **TomTom:** free up to 200,000 traffic flow tiles a month, no credit card. One tile per place per run is 164 × 24 × 31 ≈ 122,000 a month, plus a few for retries and local runs. Over the limit, TomTom answers 429; the run still writes weather and air, and places keep their last traffic value.
- **SSM Parameter Store:** a standard SecureString with the default `aws/ssm` key is free.
- **AWS:** 720 runs a month. That is well inside the Lambda, EventBridge Scheduler and S3 free tiers, so expect about $0 a month.
- **Today's Tone:** at most two Bedrock requests a day, about 3,000 input and 400 output tokens, roughly $0.002 a day at Nova 2 Lite on-demand prices (an estimate), so about $0.06 a month. Its Open-Meteo history adds 164 calls a day, keeping the total under the 10,000 limit.
