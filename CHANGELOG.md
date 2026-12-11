# Changelog

All notable changes to @zapiack/nestjs are listed here. Versions follow [semantic versioning](https://semver.org).

## 0.2.3

- Works with @zapiack/node 0.4.0, which adds embedded push templates.

## 0.2.2

- Works with @zapiack/node 0.3.0, which adds push templates.

## 0.2.1

- Voice & Video is in pilot beta. An account needs access before it can create a room, start a call or mint a call token; until then those requests fail with HTTP 403 and the error code `calls_pilot_access_required` (`ZapiackError.code`, the same in every SDK). Request access in the Zapiack dashboard under Voice & Video.

## 0.2.0

Follows `@zapiack/node` 0.2.0, which adds Realtime and Calls; the injected client has `realtime` and `calls`.

## 0.1.0

First release.

The Node client as an injectable NestJS module, with a guard that verifies webhook signatures.
