# Infrastructure: the world data job

Every hour, at five past, EventBridge Scheduler runs a Lambda. The Lambda fetches the current weather and air quality for every place on the planet from Open-Meteo, then writes them to `world.json` in a private S3 bucket. Each place keeps its last good value if a fetch fails, so a bad request never blanks part of the planet.

```
EventBridge Scheduler (cron, :05 every hour)
  └─> Lambda UpdateWorld (Node 22, arm64)
        ├─> Open-Meteo forecast API     (weather)
        ├─> Open-Meteo air quality API  (US + EU AQI, PM2.5, PM10, NO2, O3)
        └─> S3  s3://<bucket>/world.json
```

The places come from `public/planet/data/cities.json`, the same list the planet uses. The file format is in `lambda/world-data/world.ts`.

## Run it locally (no AWS needed)

```bash
cd infra
npm install
npm run world:local   # real API calls, writes infra/.out/world.json
```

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

## Limits and cost

- **Open-Meteo:** free, with no key, for non-commercial use only. It allows under 10,000 calls a day, 5,000 an hour and 600 a minute, and each place counts as a call. One run is 164 × 2 = 328 calls, so hourly runs come to about 7,900 a day. Don't schedule it more often than hourly.
- **AWS:** 720 runs a month. That is well inside the Lambda, EventBridge Scheduler and S3 free tiers, so expect about $0 a month.
