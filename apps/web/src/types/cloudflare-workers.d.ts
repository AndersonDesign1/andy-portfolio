/** The one binding this site reads (see lib/giveaway/hyperdrive.cloudflare.ts). */
declare module "cloudflare:workers" {
  export const env: { GIVEAWAY_DB?: { connectionString: string } };
}
