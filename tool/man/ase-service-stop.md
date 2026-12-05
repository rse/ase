# ase-service-stop(1) -- Stop the Background Service

## SYNOPSIS

`ase service stop`
\[`-h`|`--help`\]
\[`-F`|`--force`\]

## DESCRIPTION

**ase service stop** stops the per-project background service of
*ASE* (see `ase-service`(1)) via an HTTP `POST /stop` request to the
port persisted in `.ase/service.yaml`, and removes the persisted port
(and the file, if it becomes empty). This also stops a service running
in the foreground via `ase service start --foreground`. On stop, the
service ends all detachable chats (see `ase-chat`(1)) and persists the
journal of its AI usage windows, so no usage is lost.

If no port is persisted, or nothing listens on the persisted port, an
informational message is logged, a stale port is removed, and the
command exits with status `0`. If the persisted port is answered by a
foreign service (e.g., the service of another project), it is left
alone and the command exits with status `1`.

## OPTIONS

- \[`-h`|`--help`\]:
  Show usage information and exit.

- \[`-F`|`--force`\]:
  First try the regular stop via the `POST /stop` request, then
  terminate a still running service of the project on the persisted
  port and on the preferred port `project.service.port` by its process
  id, even if its token is unknown (e.g., of a service whose persisted
  port and token got lost): first with `SIGTERM`, letting it stop
  gracefully, and after 5 seconds with `SIGKILL`. A port answered by a foreign service, or by a service
  of an *ASE* version not yet reporting its process id, is reported and
  left alone.

## FILES

- `.ase/service.yaml`:
  The persisted port of the service, cleared on stop.

## EXIT STATUS

`0` if the service was stopped or was not running, `1` if the port is
in use by a foreign service or the stop request failed (resp., with
`--force`, a service could not be terminated).

## EXAMPLES

```sh
$ ase service stop
$ ase service stop --force
```

## SEE ALSO

`ase`(1), `ase-service`(1), `ase-service-start`(1),
`ase-service-status`(1), `ase-service-restart`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
