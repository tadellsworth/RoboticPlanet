#!/bin/bash
cd "$(dirname "$0")"; g++ -O3 -march=native -ffast-math -std=c++20 -pthread main.cpp -o herd 2>&1 | grep -E "error" | head
