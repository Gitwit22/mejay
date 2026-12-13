import type {RequestHandler} from 'express'
import {onRequest as accountArtist} from './account/artist'
import {onRequest as accountMe} from './account/me'
import {onRequest as accountDelete} from './account/delete'
import {onRequest as authLogin} from './auth/login'
import {onRequest as authLogout} from './auth/logout'
import {onRequest as authSetPassword} from './auth/set-password'
import {onRequest as authStart} from './auth/start'
import {onRequest as authVerifyCode} from './auth/verify-code'
import {onRequest as authVerify} from './auth/verify'
import {onRequest as billingSync} from './billing/sync'
import {onRequest as billingPortal} from './billing-portal'
import {onRequest as checkoutStatus} from './checkout-status'
import {onRequest as checkout} from './checkout'
import {onRequest as devAdminUsers} from './dev-admin/users'
import {onRequest as devAdminDeleteUser} from './dev-admin/users/[userId]'
import {onRequestGet as downloadFullProgram} from './download/full-program'
import {onRequest as entitlements} from './entitlements'
import {
  assignIsrc,
  assignGeneratedIsrc,
  createArtist,
  createPrice,
  setReleasePrice, setTrackPrice, replaceTrackCredits, getReleaseCertification, saveReleaseCertification, addRightsMaterial, deleteRightsMaterial, getArtistProfile, getArtistPagePreview, listProviderIsrcs, exportProviderIsrcs, getArtistPagePreviewImage, getOwnAudio, updateArtistProfile, replaceArtistGallery, clearTrackPrice,
  createProduct,
  createProvider,
  createRelease,
  createRightsDeclaration,
  createTrack,
  getDashboard,
  updateProviderSettings,
  getRelease,
  initiateUpload,
  listArtists,
  listReleases,
  replaceRevenueSplits,
  submitRelease,
  withdrawRelease,
  getChangeRequest,
  saveChangeRequest,
  submitChangeRequest,
  withdrawChangeRequest,
  transitionRelease,
  updateReleaseDraft,
  deleteReleaseDraft,
  updateTrack,
  finalizeUpload,
} from './marketplace'
import {commandProvider as marketplaceAdminCommandProvider, commandRelease as marketplaceAdminCommandRelease, getOverview as marketplaceAdminOverview, recordSplitDispute, replaceDiscoveryFeatures, retryProviderPayouts, getFinanceSummary as marketplaceAdminFinance, exportFinance as marketplaceAdminFinanceExport, getFinanceOrder as marketplaceAdminFinanceOrder, getReleaseReview as marketplaceAdminReleaseReview, getReviewAsset as marketplaceAdminReviewAsset, listChangeRequests, getChangeRequestReview, commandChangeRequest, createOrderDownloadLink, changeOrderBuyerEmail, lookupCustomer, setCustomerFullAccess, listDiscountCodes, createDiscountCode, updateDiscountCode} from './marketplace-admin'
import {createIndustryReportingBatch, createIndustryReportingCorrection, exportIndustryReportingBatch, getIndustryReporting, resolveIndustryReportingBatch, submitIndustryReportingBatch, validateIndustryReporting} from './marketplace-admin/reporting'
import {onRequest as stripeWebhook} from './stripe-webhook'
import {getCatalogAsset, getCatalogRelease, getCatalogShareImage, getPublicArtist, listCatalog, recordCatalogPreview, recordCatalogReleaseView} from './store'
import {createConnectDashboard, createConnectOnboarding, getConnectStatus} from './marketplace/connect'
import {getProviderReporting, getRecipientEarnings} from './marketplace/reporting'
import {getPricingPolicy} from './marketplace/pricing'
import {checkDiscountCode, claimStorePurchases, createStoreCheckout, downloadGuestFile, downloadStorePurchase, exchangeGuestAccess, getGuestOrderStatus, getStoreOrderStatus, getStorePurchaseArtwork, listStorePurchases, recoverGuestAccess} from './store/commerce'
import {getMusicDiscovery} from './music'
import {getStoriesHome, getStory, getStoryMedia, listStories, recordStoryView} from './stories'
import {commandAdminStory, createAdminStory, deleteStoryMedia, finalizeStoryUpload, getAdminStory, getStaffStoryMedia, initiateStoryUpload, listAdminStories, lookupStoryLinks, updateAdminStory} from './marketplace-admin/stories'
import {CLIENT_IP_HEADER} from './_security'
import {assignTrackIsrc, exportIsrcRecords, getIsrcRecord, getIsrcSequence, listIsrcRecords, registerExistingIsrc} from './isrc'

export type RouteHandler = (context: any) => Promise<Response> | Response

export const routes: Array<{method: string; path: string; handler: RouteHandler}> = [
  {method: 'post', path: '/api/account/artist', handler: accountArtist},
  {method: 'get', path: '/api/account/me', handler: accountMe},
  {method: 'delete', path: '/api/account', handler: accountDelete},
  {method: 'post', path: '/api/auth/login', handler: authLogin},
  {method: 'post', path: '/api/auth/logout', handler: authLogout},
  {method: 'post', path: '/api/auth/set-password', handler: authSetPassword},
  {method: 'post', path: '/api/auth/start', handler: authStart},
  {method: 'post', path: '/api/auth/verify-code', handler: authVerifyCode},
  {method: 'post', path: '/api/auth/verify', handler: authVerify},
  {method: 'post', path: '/api/billing/sync', handler: billingSync},
  {method: 'post', path: '/api/billing-portal', handler: billingPortal},
  {method: 'get', path: '/api/checkout-status', handler: checkoutStatus},
  {method: 'post', path: '/api/checkout', handler: checkout},
  {method: 'get', path: '/api/dev-admin/users', handler: devAdminUsers},
  {method: 'delete', path: '/api/dev-admin/users/:userId', handler: devAdminDeleteUser},
  {method: 'get', path: '/api/download/full-program', handler: downloadFullProgram},
  {method: 'get', path: '/api/entitlements', handler: entitlements},
  {method: 'get', path: '/api/music/discovery', handler: getMusicDiscovery},
  {method: 'get', path: '/api/stories', handler: listStories},
  {method: 'get', path: '/api/stories/home', handler: getStoriesHome},
  {method: 'get', path: '/api/stories/media/:mediaId', handler: getStoryMedia},
  {method: 'get', path: '/api/stories/:slug', handler: getStory},
  {method: 'post', path: '/api/stories/:slug/views', handler: recordStoryView},
  {method: 'get', path: '/api/store/releases', handler: listCatalog},
  {method: 'get', path: '/api/store/releases/:releaseId', handler: getCatalogRelease},
  {method: 'post', path: '/api/store/releases/:releaseId/views', handler: recordCatalogReleaseView},
  {method: 'get', path: '/api/store/artists/:slug', handler: getPublicArtist},
  {method: 'get', path: '/api/store/assets/:assetId', handler: getCatalogAsset},
  {method: 'get', path: '/api/store/assets/:assetId/share-image', handler: getCatalogShareImage},
  {method: 'post', path: '/api/store/previews', handler: recordCatalogPreview},
  {method: 'post', path: '/api/store/checkout', handler: createStoreCheckout},
  {method: 'post', path: '/api/store/discount-codes/check', handler: checkDiscountCode},
  {method: 'get', path: '/api/store/orders/by-session/:sessionId', handler: getStoreOrderStatus},
  {method: 'get', path: '/api/store/purchases', handler: listStorePurchases},
  {method: 'get', path: '/api/store/purchases/:entitlementId/files/:fileId/download', handler: downloadStorePurchase},
  {method: 'get', path: '/api/store/purchases/:entitlementId/artwork', handler: getStorePurchaseArtwork},
  {method: 'post', path: '/api/store/purchases/claim', handler: claimStorePurchases},
  {method: 'get', path: '/api/store/orders/guest/:sessionId', handler: getGuestOrderStatus},
  {method: 'post', path: '/api/store/guest-access/exchange', handler: exchangeGuestAccess},
  {method: 'post', path: '/api/store/guest-access/recover', handler: recoverGuestAccess},
  {method: 'get', path: '/api/store/guest-downloads/files/:fileId', handler: downloadGuestFile},
  {method: 'get', path: '/api/marketplace/connect', handler: getConnectStatus},
  {method: 'post', path: '/api/marketplace/connect/onboarding', handler: createConnectOnboarding},
  {method: 'post', path: '/api/marketplace/connect/dashboard', handler: createConnectDashboard},
  {method: 'get', path: '/api/marketplace/reporting', handler: getProviderReporting},
  {method: 'get', path: '/api/marketplace/pricing-policy', handler: getPricingPolicy},
  {method: 'get', path: '/api/marketplace/isrcs', handler: listProviderIsrcs},
  {method: 'get', path: '/api/marketplace/isrcs/export', handler: exportProviderIsrcs},
  {method: 'get', path: '/api/marketplace/recipient-earnings', handler: getRecipientEarnings},
  {method: 'post', path: '/api/marketplace/providers', handler: createProvider},
  {method: 'get', path: '/api/marketplace/dashboard', handler: getDashboard},
  {method: 'patch', path: '/api/marketplace/provider/settings', handler: updateProviderSettings},
  {method: 'get', path: '/api/marketplace/artists', handler: listArtists},
  {method: 'post', path: '/api/marketplace/artists', handler: createArtist},
  {method: 'get', path: '/api/marketplace/artists/:artistId/profile', handler: getArtistProfile},
  {method: 'get', path: '/api/marketplace/artists/:artistId/page-preview', handler: getArtistPagePreview},
  {method: 'get', path: '/api/marketplace/artists/:artistId/page-preview/images/:assetId', handler: getArtistPagePreviewImage},
  {method: 'get', path: '/api/marketplace/assets/:assetId/audio', handler: getOwnAudio},
  {method: 'put', path: '/api/marketplace/artists/:artistId/profile', handler: updateArtistProfile},
  {method: 'put', path: '/api/marketplace/artists/:artistId/gallery', handler: replaceArtistGallery},
  {method: 'get', path: '/api/marketplace/releases', handler: listReleases},
  {method: 'post', path: '/api/marketplace/releases', handler: createRelease},
  {method: 'get', path: '/api/marketplace/releases/:releaseId', handler: getRelease},
  {method: 'patch', path: '/api/marketplace/releases/:releaseId', handler: updateReleaseDraft},
  {method: 'delete', path: '/api/marketplace/releases/:releaseId', handler: deleteReleaseDraft},
  {method: 'post', path: '/api/marketplace/releases/:releaseId/tracks', handler: createTrack},
  {method: 'patch', path: '/api/marketplace/tracks/:trackId', handler: updateTrack},
  {method: 'post', path: '/api/marketplace/uploads', handler: initiateUpload},
  {method: 'post', path: '/api/marketplace/uploads/finalize', handler: finalizeUpload},
  {method: 'post', path: '/api/marketplace/rights-declarations', handler: createRightsDeclaration},
  {method: 'post', path: '/api/marketplace/tracks/:trackId/isrc-assignments', handler: assignIsrc},
  {method: 'post', path: '/api/marketplace/tracks/:trackId/isrc-assignments/generated', handler: assignGeneratedIsrc},
  {method: 'post', path: '/api/marketplace/products', handler: createProduct},
  {method: 'post', path: '/api/marketplace/products/:productId/prices', handler: createPrice},
  {method: 'put', path: '/api/marketplace/releases/:releaseId/price', handler: setReleasePrice},
  {method: 'put', path: '/api/marketplace/tracks/:trackId/price', handler: setTrackPrice},
  {method: 'put', path: '/api/marketplace/tracks/:trackId/credits', handler: replaceTrackCredits},
  {method: 'get', path: '/api/marketplace/releases/:releaseId/certification', handler: getReleaseCertification},
  {method: 'put', path: '/api/marketplace/releases/:releaseId/certification', handler: saveReleaseCertification},
  {method: 'post', path: '/api/marketplace/releases/:releaseId/rights-materials', handler: addRightsMaterial},
  {method: 'delete', path: '/api/marketplace/rights-materials/:materialId', handler: deleteRightsMaterial},
  {method: 'delete', path: '/api/marketplace/tracks/:trackId/price', handler: clearTrackPrice},
  {method: 'put', path: '/api/marketplace/tracks/:trackId/revenue-splits', handler: replaceRevenueSplits},
  {method: 'post', path: '/api/marketplace/releases/:releaseId/submit', handler: submitRelease},
  {method: 'post', path: '/api/marketplace/releases/:releaseId/withdraw', handler: withdrawRelease},
  {method: 'get', path: '/api/marketplace/releases/:releaseId/change-request', handler: getChangeRequest},
  {method: 'put', path: '/api/marketplace/releases/:releaseId/change-request', handler: saveChangeRequest},
  {method: 'post', path: '/api/marketplace/releases/:releaseId/change-request/submit', handler: submitChangeRequest},
  {method: 'post', path: '/api/marketplace/releases/:releaseId/change-request/withdraw', handler: withdrawChangeRequest},
  {method: 'post', path: '/api/marketplace/releases/:releaseId/transitions', handler: transitionRelease},
  {method: 'get', path: '/api/isrc/sequence', handler: getIsrcSequence},
  {method: 'get', path: '/api/isrc/export', handler: exportIsrcRecords},
  {method: 'get', path: '/api/isrc/:id', handler: getIsrcRecord},
  {method: 'get', path: '/api/isrc', handler: listIsrcRecords},
  {method: 'post', path: '/api/tracks/:trackId/isrc/assign', handler: assignTrackIsrc},
  {method: 'post', path: '/api/tracks/:trackId/isrc/existing', handler: registerExistingIsrc},
  {method: 'post', path: '/api/marketplace-admin/releases/:releaseId/commands', handler: marketplaceAdminCommandRelease},
  {method: 'post', path: '/api/marketplace-admin/providers/:providerId/commands', handler: marketplaceAdminCommandProvider},
  {method: 'post', path: '/api/marketplace-admin/split-disputes', handler: recordSplitDispute},
  {method: 'post', path: '/api/marketplace-admin/payouts/retry', handler: retryProviderPayouts},
  {method: 'get', path: '/api/marketplace-admin/overview', handler: marketplaceAdminOverview},
  {method: 'get', path: '/api/marketplace-admin/finance', handler: marketplaceAdminFinance},
  {method: 'get', path: '/api/marketplace-admin/finance/export', handler: marketplaceAdminFinanceExport},
  {method: 'get', path: '/api/marketplace-admin/finance/orders/:orderId', handler: marketplaceAdminFinanceOrder},
  {method: 'get', path: '/api/marketplace-admin/customers', handler: lookupCustomer},
  {method: 'post', path: '/api/marketplace-admin/customers/:userId/full-access', handler: setCustomerFullAccess},
  {method: 'post', path: '/api/marketplace-admin/finance/orders/:orderId/download-link', handler: createOrderDownloadLink},
  {method: 'post', path: '/api/marketplace-admin/finance/orders/:orderId/buyer-email', handler: changeOrderBuyerEmail},
  {method: 'get', path: '/api/marketplace-admin/releases/:releaseId/review', handler: marketplaceAdminReleaseReview},
  {method: 'get', path: '/api/marketplace-admin/assets/:assetId', handler: marketplaceAdminReviewAsset},
  {method: 'get', path: '/api/marketplace-admin/change-requests', handler: listChangeRequests},
  {method: 'get', path: '/api/marketplace-admin/stories', handler: listAdminStories},
  {method: 'post', path: '/api/marketplace-admin/stories', handler: createAdminStory},
  {method: 'get', path: '/api/marketplace-admin/stories/lookup', handler: lookupStoryLinks},
  {method: 'get', path: '/api/marketplace-admin/stories/media/:mediaId', handler: getStaffStoryMedia},
  {method: 'post', path: '/api/marketplace-admin/stories/media/:mediaId/finalize', handler: finalizeStoryUpload},
  {method: 'delete', path: '/api/marketplace-admin/stories/media/:mediaId', handler: deleteStoryMedia},
  {method: 'get', path: '/api/marketplace-admin/stories/:storyId', handler: getAdminStory},
  {method: 'put', path: '/api/marketplace-admin/stories/:storyId', handler: updateAdminStory},
  {method: 'post', path: '/api/marketplace-admin/stories/:storyId/commands', handler: commandAdminStory},
  {method: 'post', path: '/api/marketplace-admin/stories/:storyId/media', handler: initiateStoryUpload},
  {method: 'get', path: '/api/marketplace-admin/change-requests/:changeRequestId', handler: getChangeRequestReview},
  {method: 'post', path: '/api/marketplace-admin/change-requests/:changeRequestId/commands', handler: commandChangeRequest},
  {method: 'put', path: '/api/marketplace-admin/discovery/features', handler: replaceDiscoveryFeatures},
  {method: 'get', path: '/api/marketplace-admin/discount-codes', handler: listDiscountCodes},
  {method: 'post', path: '/api/marketplace-admin/discount-codes', handler: createDiscountCode},
  {method: 'patch', path: '/api/marketplace-admin/discount-codes/:codeId', handler: updateDiscountCode},
  {method: 'get', path: '/api/marketplace-admin/reporting', handler: getIndustryReporting},
  {method: 'post', path: '/api/marketplace-admin/reporting/validate', handler: validateIndustryReporting},
  {method: 'post', path: '/api/marketplace-admin/reporting/batches', handler: createIndustryReportingBatch},
  {method: 'get', path: '/api/marketplace-admin/reporting/batches/:batchId/export', handler: exportIndustryReportingBatch},
  {method: 'post', path: '/api/marketplace-admin/reporting/batches/:batchId/submit', handler: submitIndustryReportingBatch},
  {method: 'post', path: '/api/marketplace-admin/reporting/batches/:batchId/resolve', handler: resolveIndustryReportingBatch},
  {method: 'post', path: '/api/marketplace-admin/reporting/events/:eventId/corrections', handler: createIndustryReportingCorrection},
  {method: 'post', path: '/api/stripe-webhook', handler: stripeWebhook},
]

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

let warnedMissingProxySecret = false

/**
 * Resolve the caller IP for rate limiting. The Cloudflare Pages proxy forwards the edge-verified
 * client IP alongside a shared secret; requests that don't carry the secret fall back to the
 * trusted-proxy `req.ip`.
 */
export function resolveClientIp(request: Parameters<RequestHandler>[0], env: Record<string, unknown>): string {
  const secret = typeof env.API_PROXY_SECRET === 'string' ? env.API_PROXY_SECRET.trim() : ''
  const forwarded = (request.get('x-mejay-proxy-client-ip') || '').trim()
  if (secret) {
    const presented = (request.get('x-mejay-proxy-secret') || '').trim()
    if (forwarded && presented && timingSafeEqualString(presented, secret)) return forwarded
    return request.ip || 'unknown'
  }
  if (env.NODE_ENV === 'production' && !warnedMissingProxySecret) {
    warnedMissingProxySecret = true
    console.warn('API_PROXY_SECRET is not set; rate limiting trusts the cf-connecting-ip header')
  }
  return (request.get('cf-connecting-ip') || '').trim() || request.ip || 'unknown'
}

export function adaptRoute(handler: RouteHandler, env: Record<string, unknown>): RequestHandler {
  return async (request, response, next) => {
    try {
      // Express resolves protocol from the trusted proxy hop ('trust proxy'). Never build the
      // request URL from X-Forwarded-Host: it is client-controlled.
      const protocol = request.protocol
      const host = request.get('host')
      const headers = new Headers()
      for (const [key, value] of Object.entries(request.headers)) {
        if (Array.isArray(value)) value.forEach((item) => headers.append(key, item))
        else if (value !== undefined) headers.set(key, value)
      }
      headers.set(CLIENT_IP_HEADER, resolveClientIp(request, env))

      const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body
      const webRequest = new Request(`${protocol}://${host}${request.originalUrl}`, {
        method: request.method,
        headers,
        body,
        duplex: body ? 'half' : undefined,
      } as RequestInit)
      const webResponse = await handler({request: webRequest, env, params: request.params})

      response.status(webResponse.status)
      webResponse.headers.forEach((value, key) => {
        if (!key.toLowerCase().startsWith('access-control-')) response.setHeader(key, value)
      })
      const responseBody = Buffer.from(await webResponse.arrayBuffer())
      response.send(responseBody)
    } catch (error) {
      next(error)
    }
  }
}