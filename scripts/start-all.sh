#!/bin/bash
bash scripts/start-backend.sh &
bash scripts/start-frontend.sh &
wait
