# Releasing

Releases are cut by merging a pull request. Nobody publishes from a laptop, and there is no npm token.

## Cut a release

1. Merge pull requests into `main` with [Conventional Commits](https://www.conventionalcommits.org) titles (`fix:`, `feat:`, `feat!:`). The title of a squash merge is what counts.
2. The release App keeps a pull request named `chore(main): release <version>` up to date. It bumps `package.json` and writes `CHANGELOG.md`. Edit the changelog on that pull request if it needs more detail.
3. Merge the release pull request. It needs the same approvals as any other pull request.
4. The `Release` workflow tags the commit, creates the GitHub release, builds and tests the package, and then waits.
5. A member of `ssv-team-lead` approves the `npm` deployment on the workflow run. The person who merged the release pull request cannot approve it.
6. The workflow publishes the tarball it built to npm with provenance.

## Which version and npm tag

| Branch        | Versions          | npm tag                                                   |
| ------------- | ----------------- | --------------------------------------------------------- |
| `main`        | `2.0.0-hoodi.N`   | `hoodi`                                                   |
| `version/1.x` | `1.1.x` and `1.x` | `latest`, or `release-1.x` once a newer major is `latest` |

A pre-release never moves `latest`: its npm tag is the name in the version, so `2.0.0-hoodi.1` goes to `hoodi`.

To ship stable `2.0.0` from `main`, remove `versioning`, `prerelease` and `prerelease-type` from `release-please-config.json` in a pull request with the title `chore: release 2.0.0` and this line in its body:

```
Release-As: 2.0.0
```

## Fix a 1.x bug

Open the pull request against `version/1.x`. That branch has its own release pull request and publishes the same way.

## If the publish job fails

The tag and GitHub release already exist. Fix the cause and use **Re-run failed jobs** on the same workflow run; it publishes the same commit. npm never lets a version be published twice, so a version that did reach npm cannot be replaced: release the next one.

## Check a published version

```bash
npm view @ssv-labs/ssv-sdk@<version> dist.attestations
npm audit signatures
```

The provenance on npmjs.com links the version to the commit and the workflow run that built it.

## Break-glass

npm owners can publish by hand with 2FA if GitHub Actions is unavailable. Tokens are disallowed on the package, so this cannot be automated. Record the reason in the release notes.
