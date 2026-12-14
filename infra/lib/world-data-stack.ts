import * as path from "node:path";
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import { NodejsFunction, OutputFormat } from "aws-cdk-lib/aws-lambda-nodejs";
import { Schedule, ScheduleExpression } from "aws-cdk-lib/aws-scheduler";
import { LambdaInvoke } from "aws-cdk-lib/aws-scheduler-targets";
import type { Construct } from "constructs";

const WORLD_KEY = "world.json";
/** SecureString with the TomTom API key. Created by hand (see infra/README.md), so the key never touches code. */
const TOMTOM_KEY_PARAM = "/sound-of-the-city/tomtom-api-key";

/**
 * The world data job: every hour a Lambda fetches the conditions of every place on the planet and writes
 * them to world.json in a private bucket. CloudFront goes in front of the bucket when the browser starts
 * reading the file.
 */
export class WorldDataStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const bucket = new s3.Bucket(this, "WorldData", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy: RemovalPolicy.RETAIN, // keep the data if the stack is ever deleted
    });

    const worldDataCors = new cloudfront.ResponseHeadersPolicy(this, "WorldDataCors", {
      corsBehavior: {
        accessControlAllowCredentials: false,
        accessControlAllowHeaders: ["*"],
        accessControlAllowMethods: ["GET", "HEAD"],
        accessControlAllowOrigins: ["*"],
        originOverride: true,
      },
    });
    const distribution = new cloudfront.Distribution(this, "WorldDataDistribution", {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: worldDataCors,
      },
    });

    const fn = new NodejsFunction(this, "UpdateWorld", {
      entry: path.join(__dirname, "..", "lambda", "world-data", "handler.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.minutes(2),
      environment: { BUCKET_NAME: bucket.bucketName, WORLD_KEY, TOMTOM_KEY_PARAM, NODE_OPTIONS: "--enable-source-maps" },
      logGroup: new logs.LogGroup(this, "UpdateWorldLogs", {
        retention: logs.RetentionDays.TWO_WEEKS,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      bundling: { minify: true, sourceMap: true, target: "node22", format: OutputFormat.CJS },
      description: "Fetches weather, air quality and traffic for every place and writes world.json",
    });
    // Only the one file: read the last version (the fallback when a fetch fails), write the new one
    bucket.grantRead(fn, WORLD_KEY);
    bucket.grantPut(fn, WORLD_KEY);
    // Read only the TomTom key. The default aws/ssm KMS key decrypts it with no extra grant.
    fn.addToRolePolicy(new iam.PolicyStatement({
      actions: ["ssm:GetParameter"],
      resources: [this.formatArn({ service: "ssm", resource: "parameter", resourceName: TOMTOM_KEY_PARAM.slice(1) })],
    }));

    // Five past the hour: Open-Meteo's hourly air quality values are in by then
    new Schedule(this, "Hourly", {
      schedule: ScheduleExpression.cron({ minute: "5" }),
      target: new LambdaInvoke(fn, { retryAttempts: 2, maxEventAge: Duration.minutes(30) }),
      description: "Refresh world.json every hour",
    });

    new CfnOutput(this, "BucketName", { value: bucket.bucketName });
    new CfnOutput(this, "FunctionName", { value: fn.functionName });
    new CfnOutput(this, "WorldObject", { value: `s3://${bucket.bucketName}/${WORLD_KEY}` });
    new CfnOutput(this, "WorldDataUrl", { value: `https://${distribution.distributionDomainName}/${WORLD_KEY}` });
  }
}
