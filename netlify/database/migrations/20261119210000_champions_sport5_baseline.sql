-- Champions League moved to Sport 5, whose pages carry no dates, so the
-- channel's 48-hour rule can't hold back the early-November recaps already
-- listed there. Mark them as seen; only recaps added after this get posted.
INSERT INTO football_channel_sources VALUES ('@rsfootballhighlights','champions') ON CONFLICT DO NOTHING;
INSERT INTO football_channel_posts (channel,url,status) VALUES
  ('@rsfootballhighlights','https://vod.sport5.co.il/?Vc=893&Vi=566316','baseline'),
  ('@rsfootballhighlights','https://vod.sport5.co.il/?Vc=893&Vi=566315','baseline'),
  ('@rsfootballhighlights','https://vod.sport5.co.il/?Vc=893&Vi=566310','baseline')
ON CONFLICT DO NOTHING;
